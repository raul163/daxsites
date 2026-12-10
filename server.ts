import crypto from 'node:crypto';
import path from 'node:path';
import express, { Request, Response } from 'express';
import dotenv from 'dotenv';
import QRCode from 'qrcode';
import { createServer as createViteServer } from 'vite';
import { ensureSeeded } from './src/db/seed.ts';
import {
  activateSubscriptionFromPayment,
  adminDecidePixPayment,
  adminUpdateSupportTicket,
  adminUpdateUserSubscription,
  anonymizeAndDeleteUserAccount,
  cancelUserSubscription,
  countAdminUsers,
  createCoupon,
  createCreatorSiteWithVersion,
  createEncryptedBackupSnapshot,
  createLocalUser,
  createProjectVersionSnapshot,
  createSecurityIncidentRecord,
  createSupportTicket,
  createToolFeedback,
  createUserCollection,
  createUserNotification,
  createUserProject,
  createUserSession,
  decryptUserMfaSecret,
  deleteCoupon,
  deleteUserCollection,
  deleteUserCreatorSite,
  deleteUserGeneration,
  deleteUserProject,
  disableUserMfa,
  duplicateUserProject,
  exportUserPersonalData,
  getAdminOverview,
  getAdminSecurityOverview,
  getAllSettings,
  getCouponByCode,
  getEffectiveCommercialSettings,
  getOrCreateFirebaseUser,
  getPlanBySlug,
  getPublishedCreatorSiteBySlug,
  getSetting,
  getUserAchievementsData,
  getUserActiveSubscription,
  getUserByEmail,
  getUserById,
  getUserCreatorSiteById,
  getUserDailyUsageLast7Days,
  getUserReferralSummary,
  listAllCoupons,
  listAllPlans,
  listCreatorSiteVersions,
  listProjectVersions,
  listPromptLibrary,
  listUserActiveSessions,
  listUserCollections,
  listUserCreatorSites,
  listUserGenerations,
  listUserLgpdRequests,
  listUserNotifications,
  listUserPayments,
  listUserProjects,
  listUserSupportTickets,
  logSecurityAudit,
  markAllNotificationsRead,
  markNotificationRead,
  markPaymentRejected,
  markProOnboardingSeen,
  promoteUserToAdmin,
  recordFailedLoginAttempt,
  recordFunnelEvent,
  releaseUserUsage,
  reserveUserUsage,
  resetFailedLoginAttempts,
  resetPasswordWithToken,
  resetUserMonthlyUsageIfDue,
  restoreCreatorSiteVersion,
  restoreProjectVersion,
  revokeAllUserSessions,
  revokeSessionByJti,
  revokeUserSessionById,
  saveAiGeneration,
  setResetTokenForEmail,
  setSetting,
  setUserMfaSecret,
  setVerificationTokenForUser,
  toSafeUser,
  toggleGenerationFavorite,
  updateCoupon,
  updateCreatorSiteWithVersion,
  updateSecurityIncidentRecord,
  updateUserCollection,
  updateUserPassword,
  updateUserPrivacyConsent,
  updateUserProfile,
  updateUserProject,
  upsertPlan,
  validateActiveUserSession,
  verifyBackupRecordRestore,
  verifyUserEmailByToken,
} from './src/db/repository.ts';
import {
  ALL_TOOLS,
  BillingCycle,
  DetailLevel,
  ToolId,
  calculateCheckoutAmountCents,
  calculateCouponDiscount,
  canAccessLibraryItem,
  canUseCreatorSites,
  canUseTool,
  hasProTierAccess,
} from './src/domain/plans.ts';
import {
  CreatorSiteFile,
  buildSandboxedSitePreviewHtml,
  detectFileLanguage,
  sanitizeGeneratedHtml,
  sanitizeSitePath,
  slugifySiteTitle,
} from './src/domain/creatorSites.ts';
import { createZipArchive } from './src/domain/zipExport.ts';
import {
  MAX_PASSWORD_LENGTH,
  buildTotpUri,
  decryptSensitivePayload,
  encryptSensitivePayload,
  generateTotpSecret,
  hashPassword,
  isAllowedCorsOrigin,
  isValidSubscriptionStatus,
  isValidUserRole,
  sanitizeHostHeader,
  signSessionToken,
  validateEmail,
  validatePasswordStrength,
  validateSafeHttpUrl,
  verifyPassword,
  verifyPixWebhookSignature,
  verifySessionToken,
  verifyStripeSignature,
  verifyTotpCode,
} from './src/domain/security.ts';
import {
  ALLOWLISTED_TOOL_KEYS,
  LGPD_DATA_INVENTORY,
} from './src/domain/compliance.ts';
import { computeUserAnalytics } from './src/domain/aiPrompts.ts';
import {
  editCreatorSiteWithAi,
  generateCreatorSiteWithAi,
  runAiPlaygroundPair,
  runDaxAiEngine,
  runDaxAssistant,
} from './src/services/aiEngine.ts';
import {
  cancelExternalSubscriptionIfConfigured,
  createCheckoutSession,
  getPaymentGatewayStatus,
  processPixWebhookEvent,
  processStripeWebhookEvent,
} from './src/services/payments.ts';
import {
  AuthRequest,
  clearSessionCookie,
  createRateLimiter,
  csrfProtectionMiddleware,
  ensureAuthSessionSecret,
  extractRequestToken,
  getBackupEncryptionKey,
  isHttpsRequest,
  requireAdmin,
  requireAuth,
  setSessionCookie,
} from './src/middleware/auth.ts';
import { adminAuth } from './src/lib/firebase-admin.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

function safePublicError(error: unknown, fallback: string): string {
  if (!isProduction && error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

async function resolveOptionalUserId(req: Request): Promise<number | null> {
  const { token } = extractRequestToken(req);
  if (!token) return null;
  try {
    const secret = await ensureAuthSessionSecret();
    const verified = verifySessionToken(token, secret);
    if (!verified || !verified.jti) return null;
    const [activeSession, dbUser] = await Promise.all([
      validateActiveUserSession(verified.userId, verified.jti),
      getUserById(verified.userId),
    ]);
    if (!activeSession || !dbUser || dbUser.deletedAt) return null;
    return dbUser.id;
  } catch {
    // Optional token ignored
  }
  return null;
}

async function issueUserSessionCookie(
  req: Request,
  res: Response,
  user: { id: number; uid: string; email: string; role: string }
): Promise<{ token: string; jti: string }> {
  const secret = await ensureAuthSessionSecret();
  const jti = crypto.randomUUID();
  const ttlSeconds = 60 * 60 * 24 * 30;
  await createUserSession({
    userId: user.id,
    jti,
    userAgent: req.get('user-agent'),
    ipAddress: req.ip,
    ttlSeconds,
  });
  const token = signSessionToken(
    { uid: user.uid, userId: user.id, email: user.email, role: user.role, jti },
    secret,
    ttlSeconds
  );
  setSessionCookie(req, res, token, ttlSeconds);
  return { token, jti };
}

async function createApp() {
  await ensureAuthSessionSecret().catch(() => {});
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use((req, res, next) => {
    if (isProduction && req.path !== '/api/health' && !isHttpsRequest(req)) {
      const safeHost = sanitizeHostHeader(req.get('host'));
      if (safeHost) {
        return res.redirect(301, `https://${safeHost}${req.originalUrl}`);
      }
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (isProduction || isHttpsRequest(req)) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }

    const scriptSrc = isProduction
      ? "'self' https://apis.google.com https://www.gstatic.com"
      : "'self' 'unsafe-inline' 'unsafe-eval' https://apis.google.com https://www.gstatic.com";

    const cspDirectives = [
      "default-src 'self'",
      `script-src ${scriptSrc}`,
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' data: https://fonts.gstatic.com",
      "img-src 'self' data: blob: https:",
      "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://api.stripe.com wss:",
      "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com",
      "object-src 'none'",
      "base-uri 'self'",
      "frame-ancestors 'self' https://*.aistudio.google.com https://aistudio.google.com https://*.google.com",
    ];
    res.setHeader('Content-Security-Policy', cspDirectives.join('; '));

    const requestOrigin = req.headers.origin;
    const hostHeader = (req.headers['x-forwarded-host'] as string | undefined) || req.get('host');
    if (requestOrigin) {
      const allowed = isAllowedCorsOrigin({
        origin: requestOrigin,
        requestHost: hostHeader,
        configuredOriginsCsv: process.env.ALLOWED_ORIGINS,
        appUrl: process.env.APP_URL,
        isProduction,
      });
      if (!allowed) {
        if (req.path.startsWith('/api/')) {
          return res.status(403).json({ error: 'Origem CORS não autorizada.' });
        }
      } else {
        res.setHeader('Access-Control-Allow-Origin', requestOrigin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      }
      if (req.method === 'OPTIONS') {
        return res.status(204).end();
      }
    }

    return next();
  });

  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as AuthRequest).rawBody = buf.toString('utf8');
      },
    })
  );

  app.use(csrfProtectionMiddleware);

  const authLimiter = createRateLimiter({ windowMs: 10 * 60 * 1000, max: 40 });
  const aiLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 20 });
  const demoLimiter = createRateLimiter({ windowMs: 10 * 60 * 1000, max: 10 });
  const writeLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 60 });
  const webhookLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 120 });

  app.get('/api/health', async (_req: Request, res: Response) => {
    try {
      await ensureSeeded();
      res.json({ ok: true, service: 'daxSites' });
    } catch (error: unknown) {
      res.status(503).json({ ok: false, error: safePublicError(error, 'Service unavailable') });
    }
  });

  // Public Plans
  app.get('/api/plans', async (_req: Request, res: Response) => {
    try {
      await ensureSeeded();
      const plans = await listAllPlans(false);
      res.json({ plans });
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro ao listar planos.') });
    }
  });

  // Public Commercial Site Config (never exposes webhook secrets)
  app.get('/api/site-config', async (_req: Request, res: Response) => {
    try {
      await ensureSeeded();
      const [commercial, gw] = await Promise.all([
        getEffectiveCommercialSettings(),
        getPaymentGatewayStatus(),
      ]);
      res.json({
        instagramUrl: commercial.instagramUrl,
        supportEmail: commercial.supportEmail,
        pixMerchantName: commercial.pixMerchantName,
        pixKeyConfigured: gw.pixConfigured,
        pixConfigured: gw.pixConfigured,
        stripeConfigured: gw.stripeConfigured,
        proHeroHeadline: commercial.proHeroHeadline,
        proBannerText: commercial.proBannerText,
        referralEnabled: commercial.referralEnabled,
        referralRewardDescription: commercial.referralRewardDescription,
      });
    } catch (error: unknown) {
      res.status(500).json({
        error: safePublicError(error, 'Erro ao carregar configuração do site.'),
      });
    }
  });

  // Public Conversion Funnel Event Telemetry (no PII, allowlisted types)
  const ALLOWED_FUNNEL_EVENTS = new Set([
    'landing_view',
    'pro_page_view',
    'academy_view',
    'demo_run',
    'calculator_used',
    'checkout_started',
    'coupon_applied',
    'referral_shared',
  ]);
  app.post('/api/funnel/event', writeLimiter, async (req: Request, res: Response) => {
    try {
      await ensureSeeded();
      const { eventType, sessionId, planSlug, source } = req.body ?? {};
      if (typeof eventType !== 'string' || !ALLOWED_FUNNEL_EVENTS.has(eventType)) {
        return res.status(400).json({ error: 'Evento inválido.' });
      }
      const optionalUserId = await resolveOptionalUserId(req);
      await recordFunnelEvent({
        eventType,
        sessionId: typeof sessionId === 'string' ? sessionId : null,
        userId: optionalUserId,
        planSlug: typeof planSlug === 'string' ? planSlug : null,
        source: typeof source === 'string' ? source : null,
      });
      res.json({ ok: true });
    } catch {
      res.status(200).json({ ok: false });
    }
  });

  // Public interactive AI Demo (rate-limited, real Gemini API)
  app.post('/api/ai/demo', demoLimiter, async (req: Request, res: Response) => {
    try {
      await ensureSeeded();
      const {
        inputText,
        tool = 'prompt_enhancer',
        detailLevel = 'balanced',
        category,
        context,
        sessionId,
      } = req.body ?? {};
      if (typeof inputText !== 'string' || inputText.trim().length < 5) {
        return res.status(400).json({ error: 'Descreva sua ideia com pelo menos 5 caracteres.' });
      }
      if (inputText.length > 1600) {
        return res.status(400).json({ error: 'Na demonstração pública, o limite é de 1.600 caracteres.' });
      }
      const validTool: ToolId =
        tool === 'prompt_analyzer' || tool === 'response_enhancer' || tool === 'prompt_master'
          ? tool
          : 'prompt_enhancer';
      const validDetail: DetailLevel =
        detailLevel === 'concise' || detailLevel === 'exhaustive' ? detailLevel : 'balanced';

      const validTargetPlatform =
        context &&
        typeof context === 'object' &&
        ['universal', 'chatgpt', 'claude', 'gemini', 'coding_agent'].includes(
          String((context as Record<string, unknown>).targetPlatform ?? '')
        )
          ? (String((context as Record<string, unknown>).targetPlatform) as
              | 'universal'
              | 'chatgpt'
              | 'claude'
              | 'gemini'
              | 'coding_agent')
          : undefined;

      const cleanContext =
        context && typeof context === 'object'
          ? {
              audience: typeof context.audience === 'string' ? context.audience.slice(0, 120) : undefined,
              tone: typeof context.tone === 'string' ? context.tone.slice(0, 80) : undefined,
              outputFormat:
                typeof context.outputFormat === 'string' ? context.outputFormat.slice(0, 80) : undefined,
              targetPlatform: validTargetPlatform,
            }
          : undefined;

      const result = await runDaxAiEngine({
        tool: validTool,
        inputText,
        detailLevel: validDetail,
        category: typeof category === 'string' ? category.slice(0, 60) : undefined,
        context: cleanContext,
      });

      await recordFunnelEvent({
        eventType: 'demo_run',
        sessionId: typeof sessionId === 'string' ? sessionId : null,
        source: validTool,
      });

      res.json(result);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Erro ao processar demonstração com IA.';
      res.status(502).json({ error: msg });
    }
  });

  // Auth: Register
  app.post('/api/auth/register', authLimiter, async (req: Request, res: Response) => {
    try {
      await ensureSeeded();
      const { name, email, password, referralCode, analyticsConsent } = req.body ?? {};
      if (typeof name !== 'string' || name.trim().length < 2) {
        return res.status(400).json({ error: 'Informe seu nome completo (mínimo 2 caracteres).' });
      }
      if (typeof email !== 'string' || !validateEmail(email)) {
        return res.status(400).json({ error: 'Informe um endereço de e-mail válido.' });
      }
      if (typeof password !== 'string') {
        return res.status(400).json({ error: 'Informe uma senha válida.' });
      }
      const strength = validatePasswordStrength(password);
      if (!strength.valid) {
        return res.status(400).json({ error: strength.message });
      }

      const existing = await getUserByEmail(email);
      if (existing) {
        return res.status(409).json({ error: 'Já existe uma conta cadastrada com este e-mail.' });
      }

      const verificationToken = crypto.randomBytes(24).toString('hex');
      const user = await createLocalUser({
        uid: `local_${crypto.randomUUID()}`,
        name: name.trim().slice(0, 100),
        email,
        passwordHash: hashPassword(password),
        verificationToken,
        referralCode: typeof referralCode === 'string' ? referralCode : undefined,
        analyticsConsent: Boolean(analyticsConsent),
      });

      await createUserNotification({
        userId: user.id,
        type: 'info',
        title: 'Bem-vindo ao daxSites!',
        message: 'Explore o DAX AI Engine e confirme seu e-mail em Configurações.',
        actionTab: 'prompt_enhancer',
      });

      await issueUserSessionCookie(req, res, user);
      await logSecurityAudit({
        actorUserId: user.id,
        action: 'auth.register',
        resourceType: 'user',
        resourceId: String(user.id),
        severity: 'info',
        status: 'success',
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      });

      res.status(201).json({
        authenticated: true,
        user: toSafeUser(user),
        verificationNotice:
          'Conta criada. Confirme seu e-mail através do código de verificação para ativar toda a segurança da conta.',
        previewVerificationToken:
          !isProduction && !process.env.SMTP_HOST ? verificationToken : undefined,
      });
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro ao registrar usuário.') });
    }
  });

  // Auth: Login (lockout after 5 failures + optional 2FA TOTP)
  app.post('/api/auth/login', authLimiter, async (req: Request, res: Response) => {
    try {
      await ensureSeeded();
      const { email, password, totpCode } = req.body ?? {};
      if (typeof email !== 'string' || typeof password !== 'string') {
        return res.status(400).json({ error: 'E-mail e senha são obrigatórios.' });
      }
      if (password.length > MAX_PASSWORD_LENGTH) {
        return res.status(401).json({ error: 'E-mail ou senha inválidos.' });
      }
      const user = await getUserByEmail(email);
      if (!user || user.deletedAt) {
        await logSecurityAudit({
          action: 'auth.login_failed',
          resourceType: 'user',
          severity: 'warning',
          status: 'denied',
          ipAddress: req.ip,
          userAgent: req.get('user-agent'),
          details: { reason: 'unknown_or_deleted_account' },
        });
        return res.status(401).json({ error: 'E-mail ou senha inválidos.' });
      }

      if (user.lockedUntil && user.lockedUntil > new Date()) {
        const waitMin = Math.max(1, Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000));
        await logSecurityAudit({
          actorUserId: user.id,
          action: 'auth.login_locked',
          resourceType: 'user',
          resourceId: String(user.id),
          severity: 'warning',
          status: 'denied',
          ipAddress: req.ip,
          userAgent: req.get('user-agent'),
        });
        return res.status(429).json({
          error: `Muitas tentativas incorretas. Por segurança, aguarde ${waitMin} minuto(s) e tente novamente.`,
        });
      }

      if (!user.passwordHash || !verifyPassword(password, user.passwordHash)) {
        await recordFailedLoginAttempt(user.id);
        await logSecurityAudit({
          actorUserId: user.id,
          action: 'auth.login_failed',
          resourceType: 'user',
          resourceId: String(user.id),
          severity: 'warning',
          status: 'denied',
          ipAddress: req.ip,
          userAgent: req.get('user-agent'),
        });
        return res.status(401).json({ error: 'E-mail ou senha inválidos.' });
      }

      if (user.mfaEnabled && user.mfaSecretEnc) {
        const secret = await ensureAuthSessionSecret();
        const mfaSecret = decryptUserMfaSecret(user, getBackupEncryptionKey(secret));
        if (typeof totpCode !== 'string' || !totpCode.trim()) {
          return res.status(200).json({
            requiresMfa: true,
            message: 'Informe o código de 6 dígitos do seu aplicativo autenticador (2FA).',
          });
        }
        if (!mfaSecret || !verifyTotpCode(mfaSecret, totpCode)) {
          await recordFailedLoginAttempt(user.id);
          await logSecurityAudit({
            actorUserId: user.id,
            action: 'auth.mfa_failed',
            resourceType: 'user',
            resourceId: String(user.id),
            severity: 'high',
            status: 'denied',
            ipAddress: req.ip,
            userAgent: req.get('user-agent'),
          });
          return res.status(401).json({ error: 'Código 2FA inválido ou expirado.' });
        }
      }

      await resetFailedLoginAttempts(user.id);
      await issueUserSessionCookie(req, res, user);
      await logSecurityAudit({
        actorUserId: user.id,
        action: 'auth.login_success',
        resourceType: 'user',
        resourceId: String(user.id),
        severity: 'info',
        status: 'success',
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      });

      res.json({
        authenticated: true,
        user: toSafeUser(user),
      });
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro ao autenticar.') });
    }
  });

  // Auth: Exchange Firebase Google ID Token for HttpOnly revocable daxSites session cookie
  app.post('/api/auth/firebase-session', authLimiter, async (req: Request, res: Response) => {
    try {
      await ensureSeeded();
      const { idToken, referralCode } = req.body ?? {};
      if (typeof idToken !== 'string' || !idToken.trim()) {
        return res.status(400).json({ error: 'Token do Firebase ausente.' });
      }
      const decoded = await adminAuth.verifyIdToken(idToken);
      const email = decoded.email || `${decoded.uid}@firebase.local`;
      const user = await getOrCreateFirebaseUser({
        uid: decoded.uid,
        email,
        name: decoded.name,
        avatarUrl: decoded.picture,
        emailVerified: decoded.email_verified,
        referralCode: typeof referralCode === 'string' ? referralCode : undefined,
      });

      if (user.deletedAt) {
        return res.status(403).json({ error: 'Esta conta foi encerrada.' });
      }

      await issueUserSessionCookie(req, res, user);
      await logSecurityAudit({
        actorUserId: user.id,
        action: 'auth.firebase_login',
        resourceType: 'user',
        resourceId: String(user.id),
        severity: 'info',
        status: 'success',
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      });

      res.json({
        authenticated: true,
        user: toSafeUser(user),
      });
    } catch {
      res.status(401).json({ error: 'Falha ao validar login com Google.' });
    }
  });

  // Auth: Logout (revokes server session + clears HttpOnly cookie)
  app.post('/api/auth/logout', async (req: Request, res: Response) => {
    try {
      const { token } = extractRequestToken(req);
      if (token) {
        const secret = await ensureAuthSessionSecret();
        const verified = verifySessionToken(token, secret);
        if (verified?.jti) {
          await revokeSessionByJti(verified.userId, verified.jti);
          await logSecurityAudit({
            actorUserId: verified.userId,
            action: 'auth.logout',
            resourceType: 'user_session',
            severity: 'info',
            status: 'success',
            ipAddress: req.ip,
            userAgent: req.get('user-agent'),
          });
        }
      }
      clearSessionCookie(req, res);
      res.json({ ok: true });
    } catch {
      clearSessionCookie(req, res);
      res.json({ ok: true });
    }
  });

  // Auth: Verify Email
  app.post('/api/auth/verify-email', authLimiter, async (req: Request, res: Response) => {
    try {
      const { token } = req.body ?? {};
      if (typeof token !== 'string' || !token.trim()) {
        return res.status(400).json({ error: 'Código de verificação inválido.' });
      }
      const verified = await verifyUserEmailByToken(token.trim());
      if (!verified) {
        return res.status(400).json({ error: 'Código de verificação expirado ou inválido.' });
      }
      res.json({ ok: true, emailVerified: true });
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro ao verificar e-mail.') });
    }
  });

  // Auth: Resend verification code
  app.post(
    '/api/auth/resend-verification',
    requireAuth,
    authLimiter,
    async (req: AuthRequest, res: Response) => {
      try {
        const user = await getUserById(req.authUser!.id);
        if (!user) return res.status(404).json({ error: 'Usuário não encontrado.' });
        if (user.emailVerified) {
          return res.json({ ok: true, alreadyVerified: true });
        }
        const verificationToken = crypto.randomBytes(24).toString('hex');
        await setVerificationTokenForUser(user.id, verificationToken);
        res.json({
          ok: true,
          message: 'Novo código de verificação gerado.',
          previewVerificationToken:
            !isProduction && !process.env.SMTP_HOST ? verificationToken : undefined,
        });
      } catch (error: unknown) {
        res.status(500).json({ error: safePublicError(error, 'Erro ao gerar código.') });
      }
    }
  );

  // Auth: Request password reset
  app.post('/api/auth/forgot-password', authLimiter, async (req: Request, res: Response) => {
    try {
      const { email } = req.body ?? {};
      if (typeof email !== 'string' || !validateEmail(email)) {
        return res.status(400).json({ error: 'Informe um e-mail válido.' });
      }
      const resetToken = crypto.randomBytes(20).toString('hex');
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
      const updated = await setResetTokenForEmail(email, resetToken, expiresAt);

      res.json({
        ok: true,
        message: 'Se o e-mail estiver cadastrado, enviamos as instruções de redefinição.',
        previewResetToken:
          !isProduction && !process.env.SMTP_HOST && updated ? resetToken : undefined,
      });
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro ao solicitar recuperação.') });
    }
  });

  // Auth: Confirm password reset (revokes all active sessions)
  app.post('/api/auth/reset-password', authLimiter, async (req: Request, res: Response) => {
    try {
      const { token, newPassword } = req.body ?? {};
      if (typeof token !== 'string' || typeof newPassword !== 'string') {
        return res.status(400).json({ error: 'Token e nova senha são obrigatórios.' });
      }
      const strength = validatePasswordStrength(newPassword);
      if (!strength.valid) {
        return res.status(400).json({ error: strength.message });
      }
      const user = await resetPasswordWithToken(token.trim(), hashPassword(newPassword));
      if (!user) {
        return res.status(400).json({ error: 'Token inválido ou expirado.' });
      }
      await revokeAllUserSessions(user.id);
      await logSecurityAudit({
        actorUserId: user.id,
        action: 'auth.password_reset_completed',
        resourceType: 'user',
        resourceId: String(user.id),
        severity: 'warning',
        status: 'success',
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      });
      res.json({ ok: true, message: 'Senha atualizada e sessões anteriores revogadas.' });
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro ao redefinir senha.') });
    }
  });

  // Auth: Change password inside settings (revokes other active sessions)
  app.post(
    '/api/auth/change-password',
    requireAuth,
    authLimiter,
    async (req: AuthRequest, res: Response) => {
      try {
        const { currentPassword, newPassword } = req.body ?? {};
        if (typeof newPassword !== 'string') {
          return res.status(400).json({ error: 'Informe a nova senha.' });
        }
        const strength = validatePasswordStrength(newPassword);
        if (!strength.valid) {
          return res.status(400).json({ error: strength.message });
        }

        const user = await getUserById(req.authUser!.id);
        if (!user) return res.status(404).json({ error: 'Usuário não encontrado.' });

        if (user.passwordHash) {
          if (
            typeof currentPassword !== 'string' ||
            !verifyPassword(currentPassword, user.passwordHash)
          ) {
            return res.status(401).json({ error: 'A senha atual informada está incorreta.' });
          }
        }

        await updateUserPassword(user.id, hashPassword(newPassword));
        await revokeAllUserSessions(user.id, req.authUser!.sessionJti);
        await logSecurityAudit({
          actorUserId: user.id,
          action: 'auth.password_changed',
          resourceType: 'user',
          resourceId: String(user.id),
          severity: 'warning',
          status: 'success',
          ipAddress: req.ip,
          userAgent: req.get('user-agent'),
        });
        res.json({
          ok: true,
          message: 'Senha alterada com sucesso e demais sessões encerradas por segurança.',
        });
      } catch (error: unknown) {
        res.status(500).json({ error: safePublicError(error, 'Erro ao alterar senha.') });
      }
    }
  );

  // Auth: Active Sessions management
  app.get('/api/auth/sessions', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const sessions = await listUserActiveSessions(req.authUser!.id, req.authUser!.sessionJti);
      res.json({ sessions });
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro ao listar sessões ativas.') });
    }
  });

  app.delete(
    '/api/auth/sessions/:id',
    requireAuth,
    writeLimiter,
    async (req: AuthRequest, res: Response) => {
      try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido.' });
        const revoked = await revokeUserSessionById(req.authUser!.id, id);
        if (!revoked) return res.status(404).json({ error: 'Sessão não encontrada.' });
        await logSecurityAudit({
          actorUserId: req.authUser!.id,
          action: 'auth.session_revoked',
          resourceType: 'user_session',
          resourceId: String(id),
          severity: 'info',
          status: 'success',
          ipAddress: req.ip,
        });
        res.json({ ok: true });
      } catch (error: unknown) {
        res.status(500).json({ error: safePublicError(error, 'Erro ao encerrar sessão.') });
      }
    }
  );

  app.post(
    '/api/auth/sessions/revoke-all',
    requireAuth,
    writeLimiter,
    async (req: AuthRequest, res: Response) => {
      try {
        const includeCurrent = Boolean(req.body?.includeCurrent);
        await revokeAllUserSessions(
          req.authUser!.id,
          includeCurrent ? undefined : req.authUser!.sessionJti
        );
        if (includeCurrent) {
          clearSessionCookie(req, res);
        }
        await logSecurityAudit({
          actorUserId: req.authUser!.id,
          action: 'auth.sessions_revoked_all',
          resourceType: 'user_session',
          severity: 'warning',
          status: 'success',
          ipAddress: req.ip,
          details: { includeCurrent },
        });
        res.json({
          ok: true,
          signedOutCurrent: includeCurrent,
          message: includeCurrent
            ? 'Todas as sessões foram encerradas.'
            : 'Todas as outras sessões foram encerradas.',
        });
      } catch (error: unknown) {
        res.status(500).json({ error: safePublicError(error, 'Erro ao revogar sessões.') });
      }
    }
  );

  // Auth: 2FA / TOTP Setup, Enable & Disable
  app.post(
    '/api/auth/mfa/setup',
    requireAuth,
    authLimiter,
    async (req: AuthRequest, res: Response) => {
      try {
        const secret = generateTotpSecret();
        const otpauthUri = buildTotpUri({
          secret,
          accountEmail: req.authUser!.email,
          issuer: 'daxSites',
        });
        const qrDataUrl = await QRCode.toDataURL(otpauthUri, {
          width: 220,
          margin: 2,
          color: { dark: '#0B1120', light: '#FFFFFF' },
        });
        const sessionSecret = await ensureAuthSessionSecret();
        const setupChallenge = encryptSensitivePayload(
          JSON.stringify({
            userId: req.authUser!.id,
            secret,
            exp: Math.floor(Date.now() / 1000) + 600,
          }),
          getBackupEncryptionKey(sessionSecret)
        );
        res.json({
          secret,
          otpauthUri,
          qrDataUrl,
          setupChallenge,
        });
      } catch (error: unknown) {
        res.status(500).json({ error: safePublicError(error, 'Erro ao iniciar configuração 2FA.') });
      }
    }
  );

  app.post(
    '/api/auth/mfa/enable',
    requireAuth,
    authLimiter,
    async (req: AuthRequest, res: Response) => {
      try {
        const { setupChallenge, totpCode } = req.body ?? {};
        if (typeof setupChallenge !== 'string' || typeof totpCode !== 'string') {
          return res.status(400).json({ error: 'Desafio 2FA e código de 6 dígitos são obrigatórios.' });
        }
        const sessionSecret = await ensureAuthSessionSecret();
        const encKey = getBackupEncryptionKey(sessionSecret);
        const decrypted = decryptSensitivePayload(setupChallenge, encKey);
        if (!decrypted) {
          return res.status(400).json({ error: 'Configuração 2FA expirada. Gere um novo QR Code.' });
        }
        const parsed = JSON.parse(decrypted) as { userId: number; secret: string; exp: number };
        if (parsed.userId !== req.authUser!.id || parsed.exp < Math.floor(Date.now() / 1000)) {
          return res.status(400).json({ error: 'Configuração 2FA expirada. Tente novamente.' });
        }
        if (!verifyTotpCode(parsed.secret, totpCode)) {
          return res.status(400).json({ error: 'Código 2FA inválido. Confira o relógio do aparelho.' });
        }
        const updated = await setUserMfaSecret(req.authUser!.id, parsed.secret, encKey);
        await logSecurityAudit({
          actorUserId: req.authUser!.id,
          action: 'auth.mfa_enabled',
          resourceType: 'user',
          resourceId: String(req.authUser!.id),
          severity: 'info',
          status: 'success',
          ipAddress: req.ip,
        });
        res.json({ ok: true, user: updated ? toSafeUser(updated) : null });
      } catch (error: unknown) {
        res.status(500).json({ error: safePublicError(error, 'Erro ao ativar 2FA.') });
      }
    }
  );

  app.post(
    '/api/auth/mfa/disable',
    requireAuth,
    authLimiter,
    async (req: AuthRequest, res: Response) => {
      try {
        const { totpCode, currentPassword } = req.body ?? {};
        const user = await getUserById(req.authUser!.id);
        if (!user) return res.status(404).json({ error: 'Usuário não encontrado.' });

        if (user.passwordHash) {
          if (typeof currentPassword !== 'string' || !verifyPassword(currentPassword, user.passwordHash)) {
            return res.status(401).json({ error: 'Senha atual incorreta.' });
          }
        }
        if (user.mfaEnabled && user.mfaSecretEnc) {
          const sessionSecret = await ensureAuthSessionSecret();
          const mfaSecret = decryptUserMfaSecret(user, getBackupEncryptionKey(sessionSecret));
          if (!mfaSecret || typeof totpCode !== 'string' || !verifyTotpCode(mfaSecret, totpCode)) {
            return res.status(401).json({ error: 'Código 2FA inválido.' });
          }
        }

        const updated = await disableUserMfa(user.id);
        await logSecurityAudit({
          actorUserId: user.id,
          action: 'auth.mfa_disabled',
          resourceType: 'user',
          resourceId: String(user.id),
          severity: 'warning',
          status: 'success',
          ipAddress: req.ip,
        });
        res.json({ ok: true, user: updated ? toSafeUser(updated) : null });
      } catch (error: unknown) {
        res.status(500).json({ error: safePublicError(error, 'Erro ao desativar 2FA.') });
      }
    }
  );

  async function buildAccountOverviewPayload(userId: number) {
    const user = await resetUserMonthlyUsageIfDue(userId);
    if (!user) return null;

    const plan = (await getPlanBySlug(user.planSlug)) ?? (await getPlanBySlug('starter'));
    const [generations, userProjects, settings, dailyUsage, achievements, collections] =
      await Promise.all([
        listUserGenerations(user.id, 150, plan?.historyRetentionDays),
        listUserProjects(user.id),
        getAllSettings(),
        getUserDailyUsageLast7Days(user.id),
        getUserAchievementsData(user.id, user.planSlug),
        listUserCollections(user.id),
      ]);

    const enabledTools = settings.enabled_tools
      ? (JSON.parse(settings.enabled_tools) as Record<string, boolean>)
      : {};

    const analytics = computeUserAnalytics({
      generations: generations.map((g) => ({
        tool: g.tool as ToolId,
        score: g.score ?? null,
        isFavorite: Boolean(g.isFavorite),
      })),
      projects: userProjects.map((p) => ({ category: p.category })),
      dailyUsageCounts: dailyUsage.map((d) => d.count),
    });

    return {
      authenticated: true,
      user: toSafeUser(user),
      plan,
      recentActivity: generations.slice(0, 10),
      recentProjects: userProjects.slice(0, 4),
      dailyUsage,
      projectCount: userProjects.length,
      collectionCount: collections.length,
      achievements,
      analytics,
      enabledTools,
    };
  }

  // Safe silent session hydration for browser page load (returns 200 authenticated:false without 401 console error)
  app.get('/api/auth/session', async (req: Request, res: Response) => {
    try {
      await ensureSeeded();
      const { token } = extractRequestToken(req);
      if (!token) {
        return res.json({ authenticated: false, user: null });
      }
      const secret = await ensureAuthSessionSecret();
      const verified = verifySessionToken(token, secret);
      if (!verified) {
        clearSessionCookie(req, res);
        return res.json({ authenticated: false, user: null });
      }
      if (verified.jti) {
        const active = await validateActiveUserSession(verified.userId, verified.jti);
        if (!active) {
          clearSessionCookie(req, res);
          return res.json({ authenticated: false, user: null });
        }
      }
      const payload = await buildAccountOverviewPayload(verified.userId);
      if (!payload) {
        clearSessionCookie(req, res);
        return res.json({ authenticated: false, user: null });
      }
      return res.json(payload);
    } catch {
      return res.json({ authenticated: false, user: null });
    }
  });

  // Auth: Current user profile + plan + usage + real 7d series + achievements (strict 401 when unauthenticated)
  app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      await ensureSeeded();
      const payload = await buildAccountOverviewPayload(req.authUser!.id);
      if (!payload) return res.status(404).json({ error: 'Usuário não encontrado.' });
      res.json(payload);
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro ao carregar dados da conta.') });
    }
  });

  app.post('/api/pro/onboarding-seen', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const updated = await markProOnboardingSeen(req.authUser!.id);
      res.json({ ok: true, user: updated ? toSafeUser(updated) : null });
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro ao atualizar onboarding.') });
    }
  });

  app.get('/api/referrals', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      await ensureSeeded();
      const summary = await getUserReferralSummary(req.authUser!.id);
      if (!summary) return res.status(404).json({ error: 'Usuário não encontrado.' });
      res.json(summary);
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro ao carregar indicações.') });
    }
  });

  app.patch(
    '/api/auth/profile',
    requireAuth,
    writeLimiter,
    async (req: AuthRequest, res: Response) => {
      try {
        const { name } = req.body ?? {};
        if (typeof name !== 'string' || name.trim().length < 2) {
          return res.status(400).json({ error: 'Nome deve ter pelo menos 2 caracteres.' });
        }
        const updated = await updateUserProfile(req.authUser!.id, name.slice(0, 100));
        if (!updated) return res.status(404).json({ error: 'Usuário não encontrado.' });
        res.json({ user: toSafeUser(updated) });
      } catch (error: unknown) {
        res.status(500).json({ error: safePublicError(error, 'Erro ao atualizar perfil.') });
      }
    }
  );

  // Admin First-Run Claim / Passcode Verification (prevents escalation when admins already exist)
  app.get('/api/admin/bootstrap-status', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      await ensureSeeded();
      const envPasscode = process.env.ADMIN_PASSCODE?.trim();
      const [storedHash, adminCount] = await Promise.all([
        getSetting('admin_passcode_hash'),
        countAdminUsers(),
      ]);
      res.json({
        isAdmin: req.authUser?.role === 'admin',
        needsInitialClaim: !envPasscode && !storedHash && adminCount === 0,
        hasEnvPasscode: Boolean(envPasscode),
      });
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro ao verificar status admin.') });
    }
  });

  app.post('/api/admin/claim', requireAuth, authLimiter, async (req: AuthRequest, res: Response) => {
    try {
      await ensureSeeded();
      const { passcode } = req.body ?? {};
      if (typeof passcode !== 'string' || passcode.length < 8 || passcode.length > MAX_PASSWORD_LENGTH) {
        return res.status(400).json({
          error: `A senha administrativa deve ter entre 8 e ${MAX_PASSWORD_LENGTH} caracteres.`,
        });
      }
      const envPasscode = process.env.ADMIN_PASSCODE?.trim();
      const [storedHash, adminCount] = await Promise.all([
        getSetting('admin_passcode_hash'),
        countAdminUsers(),
      ]);

      if (envPasscode) {
        const a = Buffer.from(passcode);
        const b = Buffer.from(envPasscode);
        if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
          await logSecurityAudit({
            actorUserId: req.authUser!.id,
            action: 'admin.claim_denied',
            resourceType: 'admin',
            severity: 'high',
            status: 'denied',
            ipAddress: req.ip,
            userAgent: req.get('user-agent'),
          });
          return res.status(403).json({ error: 'Código de administrador inválido.' });
        }
      } else if (storedHash) {
        if (!verifyPassword(passcode, storedHash)) {
          await logSecurityAudit({
            actorUserId: req.authUser!.id,
            action: 'admin.claim_denied',
            resourceType: 'admin',
            severity: 'high',
            status: 'denied',
            ipAddress: req.ip,
            userAgent: req.get('user-agent'),
          });
          return res.status(403).json({ error: 'Senha administrativa incorreta.' });
        }
      } else if (adminCount > 0) {
        await logSecurityAudit({
          actorUserId: req.authUser!.id,
          action: 'admin.claim_denied',
          resourceType: 'admin',
          severity: 'high',
          status: 'denied',
          ipAddress: req.ip,
          userAgent: req.get('user-agent'),
          details: { reason: 'admins_already_exist_without_passcode' },
        });
        return res.status(403).json({
          error:
            'Já existem administradores ativos na plataforma. Configure ADMIN_PASSCODE no servidor para reivindicação por código.',
        });
      } else {
        await setSetting('admin_passcode_hash', hashPassword(passcode));
      }

      const promoted = await promoteUserToAdmin(req.authUser!.id);
      if (promoted) {
        await issueUserSessionCookie(req, res, {
          id: promoted.id,
          uid: promoted.uid,
          email: promoted.email,
          role: 'admin',
        });
      }
      await logSecurityAudit({
        actorUserId: req.authUser!.id,
        action: 'admin.claim_granted',
        resourceType: 'admin',
        resourceId: String(req.authUser!.id),
        severity: 'high',
        status: 'success',
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      });
      res.json({ ok: true, role: 'admin' });
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro ao validar acesso administrativo.') });
    }
  });

  // DAX AI ENGINE — Authenticated Processing (atomic quota reservation before Gemini call)
  app.post('/api/ai/process', requireAuth, aiLimiter, async (req: AuthRequest, res: Response) => {
    let reservedUserId: number | null = null;
    try {
      await ensureSeeded();
      const { tool, inputText, detailLevel = 'balanced', category, title, context } = req.body ?? {};
      if (!ALL_TOOLS.some((t) => t.id === tool)) {
        return res.status(400).json({ error: 'Ferramenta de IA inválida.' });
      }
      if (typeof inputText !== 'string' || inputText.trim().length < 3) {
        return res.status(400).json({ error: 'Digite uma instrução ou texto para processar.' });
      }
      if (inputText.length > 12000) {
        return res.status(400).json({ error: 'O texto excede o limite de 12.000 caracteres.' });
      }

      const user = await resetUserMonthlyUsageIfDue(req.authUser!.id);
      if (!user) return res.status(404).json({ error: 'Usuário não encontrado.' });

      const plan = (await getPlanBySlug(user.planSlug)) ?? (await getPlanBySlug('starter'));
      if (!plan) return res.status(500).json({ error: 'Configuração de plano indisponível.' });

      const enabledRaw = await getSetting('enabled_tools');
      const enabledTools = enabledRaw
        ? (JSON.parse(enabledRaw) as Record<string, boolean>)
        : undefined;

      const accessCheck = canUseTool(plan.allowedTools, tool as ToolId, enabledTools);
      if (!accessCheck.allowed) {
        return res.status(403).json({ error: accessCheck.reason });
      }

      const reservedUser = await reserveUserUsage(user.id, 1, plan.monthlyLimit);
      if (!reservedUser) {
        return res.status(429).json({
          error: `Você atingiu o limite mensal de ${plan.monthlyLimit} execuções do plano ${plan.name}. Faça upgrade para continuar.`,
        });
      }
      reservedUserId = user.id;

      const validDetail: DetailLevel =
        detailLevel === 'concise' || detailLevel === 'exhaustive' ? detailLevel : 'balanced';

      const validTargetPlatform =
        context &&
        typeof context === 'object' &&
        ['universal', 'chatgpt', 'claude', 'gemini', 'coding_agent'].includes(
          String((context as Record<string, unknown>).targetPlatform ?? '')
        )
          ? (String((context as Record<string, unknown>).targetPlatform) as
              | 'universal'
              | 'chatgpt'
              | 'claude'
              | 'gemini'
              | 'coding_agent')
          : undefined;

      const cleanContext =
        context && typeof context === 'object'
          ? {
              audience: typeof context.audience === 'string' ? context.audience.slice(0, 120) : undefined,
              tone: typeof context.tone === 'string' ? context.tone.slice(0, 80) : undefined,
              outputFormat:
                typeof context.outputFormat === 'string' ? context.outputFormat.slice(0, 80) : undefined,
              targetPlatform: validTargetPlatform,
              refinementInstruction:
                typeof context.refinementInstruction === 'string'
                  ? context.refinementInstruction.slice(0, 400)
                  : undefined,
            }
          : undefined;

      const result = await runDaxAiEngine({
        tool: tool as ToolId,
        inputText,
        detailLevel: validDetail,
        category: typeof category === 'string' ? category.slice(0, 60) : undefined,
        context: cleanContext,
        userId: user.id,
      });

      const generatedTitle =
        typeof title === 'string' && title.trim()
          ? title.trim().slice(0, 120)
          : inputText.trim().slice(0, 64) + (inputText.trim().length > 64 ? '...' : '');

      const saved = await saveAiGeneration({
        userId: user.id,
        tool: tool as ToolId,
        category: typeof category === 'string' ? category.slice(0, 60) : undefined,
        detailLevel: validDetail,
        title: generatedTitle,
        inputText: inputText.trim(),
        outputText: result.outputText,
        analysisJson: result.analysis ? JSON.stringify(result.analysis) : undefined,
        score: result.analysis?.score,
        modelUsed: result.modelUsed,
      });

      reservedUserId = null;
      const nextCount = reservedUser.monthlyUsageCount;
      if (nextCount === Math.ceil(plan.monthlyLimit * 0.8) && plan.monthlyLimit >= 5) {
        await createUserNotification({
          userId: user.id,
          type: 'usage',
          title: '80% do limite mensal utilizado',
          message: `Você utilizou ${nextCount} de ${plan.monthlyLimit} execuções do plano ${plan.name}.`,
          actionTab: 'plan',
        });
      }

      res.json({
        generation: saved,
        outputText: result.outputText,
        analysis: result.analysis,
        modelUsed: result.modelUsed,
        latencyMs: result.latencyMs,
        monthlyUsageCount: nextCount,
        monthlyLimit: plan.monthlyLimit,
      });
    } catch (error: unknown) {
      if (reservedUserId !== null) {
        await releaseUserUsage(reservedUserId, 1);
      }
      res.status(502).json({ error: safePublicError(error, 'Erro ao executar DAX AI Engine.') });
    }
  });

  // DAX ASSISTANT — Contextual Prompt Coach (atomic quota reservation)
  app.post('/api/ai/assistant', requireAuth, aiLimiter, async (req: AuthRequest, res: Response) => {
    let reservedUserId: number | null = null;
    try {
      await ensureSeeded();
      const { goal, activeTool } = req.body ?? {};
      if (typeof goal !== 'string' || goal.trim().length < 4) {
        return res.status(400).json({ error: 'Descreva seu objetivo com pelo menos 4 caracteres.' });
      }
      if (goal.length > 2500) {
        return res.status(400).json({ error: 'A descrição excede o limite de 2.500 caracteres.' });
      }

      const user = await resetUserMonthlyUsageIfDue(req.authUser!.id);
      if (!user) return res.status(404).json({ error: 'Usuário não encontrado.' });

      const plan = (await getPlanBySlug(user.planSlug)) ?? (await getPlanBySlug('starter'));
      if (!plan) return res.status(500).json({ error: 'Configuração de plano indisponível.' });

      const reservedUser = await reserveUserUsage(user.id, 1, plan.monthlyLimit);
      if (!reservedUser) {
        return res.status(429).json({
          error: `Você atingiu o limite mensal de ${plan.monthlyLimit} execuções do plano ${plan.name}. Faça upgrade para continuar.`,
        });
      }
      reservedUserId = user.id;

      const result = await runDaxAssistant({
        goal: goal.trim(),
        planSlug: plan.slug,
        activeTool: typeof activeTool === 'string' ? activeTool.slice(0, 60) : undefined,
        userId: user.id,
      });

      const saved = await saveAiGeneration({
        userId: user.id,
        tool: result.assistant.recommendedTool,
        category: result.assistant.recommendedCategory || 'DAX Assistant',
        detailLevel: result.assistant.suggestedDetailLevel,
        title: `[DAX Assistant] ${goal.trim().slice(0, 56)}`,
        inputText: goal.trim(),
        outputText: result.assistant.readyPrompt,
        modelUsed: result.modelUsed,
      });

      reservedUserId = null;
      const nextCount = reservedUser.monthlyUsageCount;

      res.json({
        assistant: result.assistant,
        generation: saved,
        modelUsed: result.modelUsed,
        latencyMs: result.latencyMs,
        monthlyUsageCount: nextCount,
        monthlyLimit: plan.monthlyLimit,
      });
    } catch (error: unknown) {
      if (reservedUserId !== null) {
        await releaseUserUsage(reservedUserId, 1);
      }
      res.status(502).json({ error: safePublicError(error, 'Erro ao consultar o DAX Assistant.') });
    }
  });

  app.get('/api/analytics', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      await ensureSeeded();
      const payload = await buildAccountOverviewPayload(req.authUser!.id);
      if (!payload) return res.status(404).json({ error: 'Usuário não encontrado.' });
      res.json({ analytics: payload.analytics });
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro ao carregar analytics.') });
    }
  });

  // History (enforces plan retentionDays)
  app.get('/api/history', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = await getUserById(req.authUser!.id);
      const plan = user ? await getPlanBySlug(user.planSlug) : null;
      const items = await listUserGenerations(
        req.authUser!.id,
        150,
        plan?.historyRetentionDays
      );
      res.json({ items, retentionDays: plan?.historyRetentionDays ?? 14 });
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro ao listar histórico.') });
    }
  });

  app.patch(
    '/api/history/:id/favorite',
    requireAuth,
    writeLimiter,
    async (req: AuthRequest, res: Response) => {
      try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido.' });
        const updated = await toggleGenerationFavorite(
          req.authUser!.id,
          id,
          Boolean(req.body?.isFavorite)
        );
        if (!updated) return res.status(404).json({ error: 'Registro não encontrado.' });
        res.json({ item: updated });
      } catch (error: unknown) {
        res.status(500).json({ error: safePublicError(error, 'Erro ao favoritar.') });
      }
    }
  );

  app.delete(
    '/api/history/:id',
    requireAuth,
    writeLimiter,
    async (req: AuthRequest, res: Response) => {
      try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido.' });
        const deleted = await deleteUserGeneration(req.authUser!.id, id);
        if (!deleted) return res.status(404).json({ error: 'Registro não encontrado.' });
        res.json({ ok: true });
      } catch (error: unknown) {
        res.status(500).json({ error: safePublicError(error, 'Erro ao remover registro.') });
      }
    }
  );

  // PRO AI Playground (Side-by-side comparison, requires PRO/Studio + atomic 2-slot quota reservation)
  app.post('/api/ai/playground', requireAuth, aiLimiter, async (req: AuthRequest, res: Response) => {
    let reservedUserId: number | null = null;
    try {
      await ensureSeeded();
      const {
        tool = 'prompt_enhancer',
        inputText,
        detailLevelA = 'balanced',
        detailLevelB = 'exhaustive',
        category,
        contextA,
        contextB,
      } = req.body ?? {};

      const user = await resetUserMonthlyUsageIfDue(req.authUser!.id);
      if (!user) return res.status(404).json({ error: 'Usuário não encontrado.' });

      const plan = (await getPlanBySlug(user.planSlug)) ?? (await getPlanBySlug('starter'));
      if (!plan || !hasProTierAccess(plan.slug)) {
        return res.status(403).json({
          error: 'O AI Playground comparativo é exclusivo dos planos PRO e Studio.',
        });
      }

      if (typeof inputText !== 'string' || inputText.trim().length < 5) {
        return res.status(400).json({ error: 'Digite uma instrução com pelo menos 5 caracteres.' });
      }
      if (inputText.length > 8000) {
        return res.status(400).json({ error: 'O texto excede o limite de 8.000 caracteres.' });
      }

      const reservedUser = await reserveUserUsage(user.id, 2, plan.monthlyLimit);
      if (!reservedUser) {
        return res.status(429).json({
          error: `O Playground consome 2 execuções (Variante A e B). Restam ${Math.max(
            0,
            plan.monthlyLimit - user.monthlyUsageCount
          )} execuções no seu ciclo.`,
        });
      }
      reservedUserId = user.id;

      const validTool: ToolId =
        tool === 'response_enhancer' || tool === 'prompt_master' ? tool : 'prompt_enhancer';
      const validDetailA: DetailLevel =
        detailLevelA === 'concise' || detailLevelA === 'exhaustive' ? detailLevelA : 'balanced';
      const validDetailB: DetailLevel =
        detailLevelB === 'concise' || detailLevelB === 'exhaustive' ? detailLevelB : 'exhaustive';

      const sanitizeCtx = (raw: unknown) =>
        raw && typeof raw === 'object'
          ? {
              audience:
                typeof (raw as Record<string, unknown>).audience === 'string'
                  ? String((raw as Record<string, unknown>).audience).slice(0, 120)
                  : undefined,
              tone:
                typeof (raw as Record<string, unknown>).tone === 'string'
                  ? String((raw as Record<string, unknown>).tone).slice(0, 80)
                  : undefined,
              outputFormat:
                typeof (raw as Record<string, unknown>).outputFormat === 'string'
                  ? String((raw as Record<string, unknown>).outputFormat).slice(0, 80)
                  : undefined,
            }
          : undefined;

      const pair = await runAiPlaygroundPair({
        tool: validTool,
        inputText,
        detailLevelA: validDetailA,
        detailLevelB: validDetailB,
        category: typeof category === 'string' ? category.slice(0, 60) : undefined,
        contextA: sanitizeCtx(contextA),
        contextB: sanitizeCtx(contextB),
        userId: user.id,
      });

      const baseTitle = inputText.trim().slice(0, 48);
      await Promise.all([
        saveAiGeneration({
          userId: user.id,
          tool: validTool,
          category: typeof category === 'string' ? category.slice(0, 60) : 'Playground A',
          detailLevel: validDetailA,
          title: `[Playground A] ${baseTitle}`,
          inputText: inputText.trim(),
          outputText: pair.variantA.outputText,
          modelUsed: pair.variantA.modelUsed,
        }),
        saveAiGeneration({
          userId: user.id,
          tool: validTool,
          category: typeof category === 'string' ? category.slice(0, 60) : 'Playground B',
          detailLevel: validDetailB,
          title: `[Playground B] ${baseTitle}`,
          inputText: inputText.trim(),
          outputText: pair.variantB.outputText,
          modelUsed: pair.variantB.modelUsed,
        }),
      ]);

      reservedUserId = null;
      res.json({
        variantA: pair.variantA,
        variantB: pair.variantB,
        monthlyUsageCount: reservedUser.monthlyUsageCount,
        monthlyLimit: plan.monthlyLimit,
      });
    } catch (error: unknown) {
      if (reservedUserId !== null) {
        await releaseUserUsage(reservedUserId, 2);
      }
      res.status(502).json({ error: safePublicError(error, 'Erro no AI Playground.') });
    }
  });

  // Collections (PRO & Studio exclusive)
  app.get('/api/collections', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const collections = await listUserCollections(req.authUser!.id);
      res.json({ collections, proUnlocked: hasProTierAccess(req.authUser!.planSlug) });
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro ao listar coleções.') });
    }
  });

  app.post(
    '/api/collections',
    requireAuth,
    writeLimiter,
    async (req: AuthRequest, res: Response) => {
      try {
        if (!hasProTierAccess(req.authUser!.planSlug)) {
          return res.status(403).json({
            error: 'Coleções de prompts são exclusivas dos planos PRO e Studio.',
          });
        }
        const { name, description, color } = req.body ?? {};
        if (typeof name !== 'string' || name.trim().length < 2) {
          return res.status(400).json({ error: 'Informe um nome válido para a coleção.' });
        }
        const created = await createUserCollection({
          userId: req.authUser!.id,
          name,
          description: typeof description === 'string' ? description : undefined,
          color: typeof color === 'string' ? color : undefined,
        });
        res.status(201).json({ collection: created });
      } catch (error: unknown) {
        res.status(500).json({ error: safePublicError(error, 'Erro ao criar coleção.') });
      }
    }
  );

  app.patch(
    '/api/collections/:id',
    requireAuth,
    writeLimiter,
    async (req: AuthRequest, res: Response) => {
      try {
        if (!hasProTierAccess(req.authUser!.planSlug)) {
          return res.status(403).json({
            error: 'Coleções de prompts são exclusivas dos planos PRO e Studio.',
          });
        }
        const id = Number(req.params.id);
        if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido.' });
        const { name, description, color } = req.body ?? {};
        const updated = await updateUserCollection(req.authUser!.id, id, {
          name: typeof name === 'string' ? name : undefined,
          description: typeof description === 'string' ? description : undefined,
          color: typeof color === 'string' ? color : undefined,
        });
        if (!updated) return res.status(404).json({ error: 'Coleção não encontrada.' });
        res.json({ collection: updated });
      } catch (error: unknown) {
        res.status(500).json({ error: safePublicError(error, 'Erro ao atualizar coleção.') });
      }
    }
  );

  app.delete(
    '/api/collections/:id',
    requireAuth,
    writeLimiter,
    async (req: AuthRequest, res: Response) => {
      try {
        if (!hasProTierAccess(req.authUser!.planSlug)) {
          return res.status(403).json({
            error: 'Coleções de prompts são exclusivas dos planos PRO e Studio.',
          });
        }
        const id = Number(req.params.id);
        if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido.' });
        const deleted = await deleteUserCollection(req.authUser!.id, id);
        if (!deleted) return res.status(404).json({ error: 'Coleção não encontrada.' });
        res.json({ ok: true });
      } catch (error: unknown) {
        res.status(500).json({ error: safePublicError(error, 'Erro ao excluir coleção.') });
      }
    }
  );

  // Projects + Version Control
  app.get('/api/projects', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const items = await listUserProjects(req.authUser!.id);
      res.json({ projects: items });
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro ao listar projetos.') });
    }
  });

  app.post(
    '/api/projects',
    requireAuth,
    writeLimiter,
    async (req: AuthRequest, res: Response) => {
      try {
        const { title, category, tool, promptContent, notes, tags, collectionId } = req.body ?? {};
        if (typeof title !== 'string' || !title.trim()) {
          return res.status(400).json({ error: 'Informe um título para o projeto.' });
        }
        if (typeof promptContent !== 'string' || !promptContent.trim()) {
          return res.status(400).json({ error: 'O conteúdo do prompt não pode estar vazio.' });
        }
        const parsedCollectionId =
          typeof collectionId === 'number' && Number.isInteger(collectionId) && hasProTierAccess(req.authUser!.planSlug)
            ? collectionId
            : null;
        const created = await createUserProject({
          userId: req.authUser!.id,
          title: title.trim().slice(0, 140),
          category:
            typeof category === 'string' && category.trim()
              ? category.trim().slice(0, 60)
              : 'Geral',
          tool:
            typeof tool === 'string' && tool.trim()
              ? tool.trim().slice(0, 40)
              : 'prompt_enhancer',
          promptContent: promptContent.trim(),
          notes: typeof notes === 'string' ? notes.trim().slice(0, 1000) : undefined,
          tags: typeof tags === 'string' ? tags.trim().slice(0, 200) : undefined,
          collectionId: parsedCollectionId,
        });
        res.status(201).json({ project: created });
      } catch (error: unknown) {
        if (error instanceof Error && error.message.includes('Coleção selecionada')) {
          return res.status(403).json({ error: error.message });
        }
        res.status(500).json({ error: safePublicError(error, 'Erro ao salvar projeto.') });
      }
    }
  );

  app.post(
    '/api/projects/:id/duplicate',
    requireAuth,
    writeLimiter,
    async (req: AuthRequest, res: Response) => {
      try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido.' });
        const duplicated = await duplicateUserProject(req.authUser!.id, id);
        if (!duplicated) return res.status(404).json({ error: 'Projeto não encontrado.' });
        res.status(201).json({ project: duplicated });
      } catch (error: unknown) {
        res.status(500).json({ error: safePublicError(error, 'Erro ao duplicar projeto.') });
      }
    }
  );

  app.patch(
    '/api/projects/:id',
    requireAuth,
    writeLimiter,
    async (req: AuthRequest, res: Response) => {
      try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido.' });
        const { title, category, promptContent, notes, tags, isPinned, isFavorite, collectionId } =
          req.body ?? {};
        if (typeof title === 'string' && !title.trim()) {
          return res.status(400).json({ error: 'O título do projeto não pode ficar vazio.' });
        }
        if (typeof promptContent === 'string' && !promptContent.trim()) {
          return res.status(400).json({ error: 'O conteúdo do prompt não pode ficar vazio.' });
        }

        const resolvedCollectionId =
          collectionId === null
            ? null
            : typeof collectionId === 'number' && Number.isInteger(collectionId)
              ? hasProTierAccess(req.authUser!.planSlug)
                ? collectionId
                : undefined
              : undefined;

        const updated = await updateUserProject(req.authUser!.id, id, {
          title: typeof title === 'string' ? title.trim().slice(0, 140) : undefined,
          category: typeof category === 'string' ? category.trim().slice(0, 60) : undefined,
          promptContent: typeof promptContent === 'string' ? promptContent.trim() : undefined,
          notes: typeof notes === 'string' ? notes.trim().slice(0, 1000) : undefined,
          tags: typeof tags === 'string' ? tags.trim().slice(0, 200) : undefined,
          isPinned: typeof isPinned === 'boolean' ? isPinned : undefined,
          isFavorite: typeof isFavorite === 'boolean' ? isFavorite : undefined,
          collectionId: resolvedCollectionId,
        });
        if (!updated) return res.status(404).json({ error: 'Projeto não encontrado.' });
        res.json({ project: updated });
      } catch (error: unknown) {
        if (error instanceof Error && error.message.includes('Coleção selecionada')) {
          return res.status(403).json({ error: error.message });
        }
        res.status(500).json({ error: safePublicError(error, 'Erro ao atualizar projeto.') });
      }
    }
  );

  app.get('/api/projects/:id/versions', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      if (!hasProTierAccess(req.authUser!.planSlug)) {
        return res.status(403).json({
          error: 'O controle de versões de prompts é exclusivo dos planos PRO e Studio.',
        });
      }
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido.' });
      const versions = await listProjectVersions(req.authUser!.id, id);
      res.json({ versions });
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro ao carregar versões.') });
    }
  });

  app.post(
    '/api/projects/:id/versions',
    requireAuth,
    writeLimiter,
    async (req: AuthRequest, res: Response) => {
      try {
        if (!hasProTierAccess(req.authUser!.planSlug)) {
          return res.status(403).json({
            error: 'O controle de versões de prompts é exclusivo dos planos PRO e Studio.',
          });
        }
        const id = Number(req.params.id);
        if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido.' });
        const score = typeof req.body?.score === 'number' ? req.body.score : undefined;
        const version = await createProjectVersionSnapshot(req.authUser!.id, id, score);
        if (!version) return res.status(404).json({ error: 'Projeto não encontrado.' });
        res.status(201).json({ version });
      } catch (error: unknown) {
        res.status(500).json({ error: safePublicError(error, 'Erro ao salvar snapshot.') });
      }
    }
  );

  app.post(
    '/api/projects/:id/versions/:versionId/restore',
    requireAuth,
    writeLimiter,
    async (req: AuthRequest, res: Response) => {
      try {
        if (!hasProTierAccess(req.authUser!.planSlug)) {
          return res.status(403).json({
            error: 'O controle de versões de prompts é exclusivo dos planos PRO e Studio.',
          });
        }
        const id = Number(req.params.id);
        const versionId = Number(req.params.versionId);
        if (!Number.isInteger(id) || !Number.isInteger(versionId)) {
          return res.status(400).json({ error: 'ID inválido.' });
        }
        const restored = await restoreProjectVersion(req.authUser!.id, id, versionId);
        if (!restored) return res.status(404).json({ error: 'Versão não encontrada.' });
        res.json({ project: restored });
      } catch (error: unknown) {
        res.status(500).json({ error: safePublicError(error, 'Erro ao restaurar versão.') });
      }
    }
  );

  app.delete(
    '/api/projects/:id',
    requireAuth,
    writeLimiter,
    async (req: AuthRequest, res: Response) => {
      try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido.' });
        const deleted = await deleteUserProject(req.authUser!.id, id);
        if (!deleted) return res.status(404).json({ error: 'Projeto não encontrado.' });
        res.json({ ok: true });
      } catch (error: unknown) {
        res.status(500).json({ error: safePublicError(error, 'Erro ao excluir projeto.') });
      }
    }
  );

  // Notifications
  app.get('/api/notifications', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const notifications = await listUserNotifications(req.authUser!.id);
      res.json({ notifications });
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro ao carregar notificações.') });
    }
  });

  app.patch(
    '/api/notifications/:id/read',
    requireAuth,
    writeLimiter,
    async (req: AuthRequest, res: Response) => {
      try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido.' });
        const updated = await markNotificationRead(req.authUser!.id, id);
        if (!updated) return res.status(404).json({ error: 'Notificação não encontrada.' });
        res.json({ notification: updated });
      } catch (error: unknown) {
        res.status(500).json({ error: safePublicError(error, 'Erro ao atualizar notificação.') });
      }
    }
  );

  app.post(
    '/api/notifications/read-all',
    requireAuth,
    writeLimiter,
    async (req: AuthRequest, res: Response) => {
      try {
        await markAllNotificationsRead(req.authUser!.id);
        res.json({ ok: true });
      } catch (error: unknown) {
        res.status(500).json({ error: safePublicError(error, 'Erro ao marcar notificações.') });
      }
    }
  );

  // Support Tickets (Public contact form + Authenticated user center)
  app.get('/api/support/tickets', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const tickets = await listUserSupportTickets(req.authUser!.id);
      res.json({ tickets });
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro ao carregar chamados.') });
    }
  });

  app.post('/api/support/tickets', writeLimiter, async (req: AuthRequest, res: Response) => {
    try {
      await ensureSeeded();
      const { name, email, category = 'duvida', subject, message } = req.body ?? {};
      const resolvedUserId = await resolveOptionalUserId(req);

      if (typeof name !== 'string' || name.trim().length < 2) {
        return res.status(400).json({ error: 'Informe seu nome completo.' });
      }
      if (typeof email !== 'string' || !validateEmail(email)) {
        return res.status(400).json({ error: 'Informe um e-mail válido.' });
      }
      if (typeof subject !== 'string' || subject.trim().length < 3) {
        return res.status(400).json({ error: 'Informe o assunto do atendimento.' });
      }
      if (typeof message !== 'string' || message.trim().length < 8) {
        return res.status(400).json({ error: 'Descreva sua solicitação com pelo menos 8 caracteres.' });
      }

      const ticket = await createSupportTicket({
        userId: resolvedUserId,
        name,
        email,
        category: typeof category === 'string' ? category : 'duvida',
        subject,
        message,
      });

      res.status(201).json({
        ticket,
        message: 'Chamado registrado com sucesso! Nossa equipe responderá o quanto antes.',
      });
    } catch (error: unknown) {
      res.status(500).json({
        error: safePublicError(error, 'Erro ao enviar solicitação de suporte.'),
      });
    }
  });

  // Library (enforces plan entitlement on backend)
  app.get('/api/library', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      await ensureSeeded();
      const items = await listPromptLibrary();
      const userPlan = req.authUser!.planSlug;
      const mapped = items.map((item) => {
        const unlocked = canAccessLibraryItem(userPlan, item.minPlan);
        return {
          ...item,
          unlocked,
          promptTemplate: unlocked
            ? item.promptTemplate
            : 'Disponível a partir do plano ' + item.minPlan.toUpperCase() + '.',
        };
      });
      res.json({ items: mapped });
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro ao carregar biblioteca.') });
    }
  });

  // Coupons: Server-Side Preview Validation
  app.post('/api/coupons/validate', writeLimiter, async (req: Request, res: Response) => {
    try {
      await ensureSeeded();
      const { code, planSlug = 'pro', billingCycle = 'monthly' } = req.body ?? {};
      if (typeof code !== 'string' || !code.trim()) {
        return res.status(400).json({ error: 'Informe um código de cupom.' });
      }
      const plan = await getPlanBySlug(String(planSlug));
      if (!plan || !plan.isActive) {
        return res.status(404).json({ error: 'Plano não encontrado.' });
      }
      const cycle: BillingCycle = billingCycle === 'annual' ? 'annual' : 'monthly';
      const baseAmountCents = calculateCheckoutAmountCents(plan, cycle);
      const coupon = await getCouponByCode(code);
      const calc = calculateCouponDiscount(baseAmountCents, plan.slug, coupon);
      if (!calc.valid || !coupon) {
        return res.status(400).json({ valid: false, error: calc.reason || 'Cupom inválido.' });
      }
      res.json({
        valid: true,
        code: coupon.code,
        campaignName: coupon.campaignName,
        discountType: coupon.discountType,
        discountValue: coupon.discountValue,
        originalAmountCents: calc.originalAmountCents,
        discountCents: calc.discountCents,
        finalAmountCents: calc.finalAmountCents,
      });
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro ao validar cupom.') });
    }
  });

  // Billing & Checkout
  app.get('/api/billing/status', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const [userPayments, plans, gateways, commercial] = await Promise.all([
        listUserPayments(req.authUser!.id),
        listAllPlans(false),
        getPaymentGatewayStatus(),
        getEffectiveCommercialSettings(),
      ]);
      res.json({
        payments: userPayments,
        plans,
        gateways,
        pixKeyConfigured: commercial.pixKey,
      });
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro ao consultar cobrança.') });
    }
  });

  app.post(
    '/api/billing/checkout',
    requireAuth,
    writeLimiter,
    async (req: AuthRequest, res: Response) => {
      try {
        await ensureSeeded();
        const {
          planSlug,
          billingCycle = 'monthly',
          provider = 'pix',
          couponCode,
        } = req.body ?? {};
        const plan = await getPlanBySlug(String(planSlug));
        if (!plan || !plan.isActive) {
          return res.status(404).json({ error: 'Plano selecionado não encontrado.' });
        }
        const cycle: BillingCycle = billingCycle === 'annual' ? 'annual' : 'monthly';
        const gw: 'pix' | 'stripe' = provider === 'stripe' ? 'stripe' : 'pix';

        const cleanHost = sanitizeHostHeader(req.get('host'));
        const reqOrigin = cleanHost
          ? `${isHttpsRequest(req) ? 'https' : req.protocol}://${cleanHost}`
          : undefined;
        const session = await createCheckoutSession({
          userId: req.authUser!.id,
          userEmail: req.authUser!.email,
          userName: req.authUser!.name,
          plan,
          billingCycle: cycle,
          provider: gw,
          couponCode: typeof couponCode === 'string' ? couponCode : undefined,
          reqOrigin,
        });

        await recordFunnelEvent({
          eventType: 'checkout_started',
          userId: req.authUser!.id,
          planSlug: plan.slug,
          source: gw,
        });

        res.json(session);
      } catch (error: unknown) {
        const msg =
          error instanceof Error &&
          (error.message.includes('Cupom') || error.message.includes('gratuito'))
            ? error.message
            : safePublicError(error, 'Erro ao iniciar checkout.');
        res.status(400).json({ error: msg });
      }
    }
  );

  // Sandbox Webhook Confirmation (strictly blocked in production AND when live gateway is configured)
  app.post(
    '/api/billing/sandbox-webhook',
    requireAuth,
    writeLimiter,
    async (req: AuthRequest, res: Response) => {
      try {
        if (isProduction) {
          return res.status(403).json({
            error: 'Simulação de webhook não é permitida em ambiente de produção.',
          });
        }
        const { paymentId, outcome = 'approved' } = req.body ?? {};
        const numericId = Number(paymentId);
        if (!Number.isInteger(numericId)) {
          return res.status(400).json({ error: 'ID de pagamento inválido.' });
        }
        const userPayments = await listUserPayments(req.authUser!.id);
        const target = userPayments.find((p) => p.id === numericId);
        if (!target) {
          return res.status(404).json({ error: 'Pagamento não encontrado para este usuário.' });
        }
        const gwStatus = await getPaymentGatewayStatus();
        const isLiveConfigured =
          target.provider === 'pix'
            ? gwStatus.pixConfigured
            : gwStatus.stripeConfigured;
        if (isLiveConfigured) {
          return res.status(403).json({
            error:
              'O gateway ao vivo está configurado. A confirmação deve ocorrer exclusivamente pelo webhook oficial do provedor.',
          });
        }

        if (outcome === 'rejected') {
          await markPaymentRejected(target.externalPaymentId || '', 'sandbox.payment.rejected');
          return res.json({ ok: true, status: 'rejected' });
        }

        const activated = await activateSubscriptionFromPayment({
          paymentId: target.id,
          provider: target.provider === 'stripe' ? 'stripe' : 'pix',
          rawEventType: 'sandbox.webhook.payment.approved',
          webhookVerified: true,
        });

        if (activated && !activated.alreadyProcessed) {
          await createUserNotification({
            userId: req.authUser!.id,
            type: 'billing',
            title: 'Assinatura ativada via Pix/Sandbox',
            message: `Seu plano ${target.planSlug.toUpperCase()} foi confirmado e liberado.`,
            actionTab: 'plan',
          });
        }

        res.json({ ok: true, status: 'approved', activated });
      } catch (error: unknown) {
        res.status(500).json({ error: safePublicError(error, 'Erro ao processar webhook sandbox.') });
      }
    }
  );

  app.post(
    '/api/billing/cancel',
    requireAuth,
    writeLimiter,
    async (req: AuthRequest, res: Response) => {
      try {
        const activeSub = await getUserActiveSubscription(req.authUser!.id);
        if (activeSub) {
          await cancelExternalSubscriptionIfConfigured({
            provider: activeSub.provider,
            externalSubscriptionId: activeSub.externalSubscriptionId,
          });
        }
        const updated = await cancelUserSubscription(req.authUser!.id);
        await recordFunnelEvent({
          eventType: 'subscription_canceled',
          userId: req.authUser!.id,
          planSlug: activeSub?.planSlug || 'pro',
          source: activeSub?.provider || 'manual',
        });
        res.json({ ok: true, user: updated ? toSafeUser(updated) : null });
      } catch (error: unknown) {
        res.status(500).json({ error: safePublicError(error, 'Erro ao cancelar assinatura.') });
      }
    }
  );

  // Official Pix Webhook (HMAC-SHA256 verified + rate limited)
  app.post('/api/webhooks/pix', webhookLimiter, async (req: AuthRequest, res: Response) => {
    try {
      const webhookSecret = process.env.PIX_WEBHOOK_SECRET?.trim();
      if (!webhookSecret) {
        return res.status(503).json({ error: 'PIX_WEBHOOK_SECRET não configurado.' });
      }

      const valid = verifyPixWebhookSignature({
        signatureHeader: req.headers['x-pix-signature'] as string | undefined,
        rawBody: req.rawBody || '',
        secret: webhookSecret,
      });
      if (!valid) {
        await logSecurityAudit({
          action: 'webhook.pix_invalid_signature',
          resourceType: 'webhook',
          severity: 'high',
          status: 'denied',
          ipAddress: req.ip,
          userAgent: req.get('user-agent'),
        });
        return res.status(401).json({ error: 'Assinatura de webhook Pix inválida.' });
      }

      const result = await processPixWebhookEvent(req.body ?? {});
      res.status(200).json({ received: true, ...result });
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro no webhook Pix.') });
    }
  });

  // Official Stripe Webhook (recurring subscriptions + renewals + rate limited)
  app.post('/api/webhooks/stripe', webhookLimiter, async (req: AuthRequest, res: Response) => {
    try {
      const stripeSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
      if (!stripeSecret) {
        return res.status(503).json({ error: 'STRIPE_WEBHOOK_SECRET não configurado.' });
      }

      const valid = verifyStripeSignature({
        signatureHeader: req.headers['stripe-signature'] as string | undefined,
        rawBody: req.rawBody || '',
        secret: stripeSecret,
      });
      if (!valid) {
        await logSecurityAudit({
          action: 'webhook.stripe_invalid_signature',
          resourceType: 'webhook',
          severity: 'high',
          status: 'denied',
          ipAddress: req.ip,
          userAgent: req.get('user-agent'),
        });
        return res.status(401).json({ error: 'Assinatura Stripe inválida.' });
      }

      await processStripeWebhookEvent(req.body ?? {});
      res.status(200).json({ received: true });
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro no webhook Stripe.') });
    }
  });

  // LGPD & User Privacy Rights Center
  app.get('/api/privacy/overview', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const [user, sessions, requests] = await Promise.all([
        getUserById(req.authUser!.id),
        listUserActiveSessions(req.authUser!.id, req.authUser!.sessionJti),
        listUserLgpdRequests(req.authUser!.id),
      ]);
      if (!user) return res.status(404).json({ error: 'Usuário não encontrado.' });
      res.json({
        dataInventory: LGPD_DATA_INVENTORY,
        analyticsConsent: Boolean(user.analyticsConsent),
        privacyConsentAt: user.privacyConsentAt,
        sessions,
        requests,
      });
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro ao carregar central de privacidade.') });
    }
  });

  app.post('/api/privacy/consent', requireAuth, writeLimiter, async (req: AuthRequest, res: Response) => {
    try {
      const { analyticsConsent } = req.body ?? {};
      const updated = await updateUserPrivacyConsent(req.authUser!.id, Boolean(analyticsConsent));
      if (!updated) return res.status(404).json({ error: 'Usuário não encontrado.' });
      await logSecurityAudit({
        actorUserId: req.authUser!.id,
        action: 'privacy.consent_updated',
        resourceType: 'user',
        resourceId: String(req.authUser!.id),
        severity: 'info',
        status: 'success',
        ipAddress: req.ip,
        details: { analyticsConsent: Boolean(analyticsConsent) },
      });
      res.json({ ok: true, user: toSafeUser(updated) });
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro ao atualizar consentimento.') });
    }
  });

  app.get('/api/privacy/export', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const payload = await exportUserPersonalData(req.authUser!.id);
      if (!payload) return res.status(404).json({ error: 'Usuário não encontrado.' });
      await logSecurityAudit({
        actorUserId: req.authUser!.id,
        action: 'privacy.data_exported',
        resourceType: 'user',
        resourceId: String(req.authUser!.id),
        severity: 'info',
        status: 'success',
        ipAddress: req.ip,
      });
      res.json(payload);
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro ao exportar dados pessoais.') });
    }
  });

  app.post(
    '/api/privacy/delete-account',
    requireAuth,
    authLimiter,
    async (req: AuthRequest, res: Response) => {
      try {
        const { confirmationText, currentPassword } = req.body ?? {};
        if (confirmationText !== 'EXCLUIR MINHA CONTA') {
          return res.status(400).json({
            error: 'Digite exatamente "EXCLUIR MINHA CONTA" para confirmar a exclusão/anonimização.',
          });
        }
        const user = await getUserById(req.authUser!.id);
        if (!user || user.deletedAt) {
          return res.status(404).json({ error: 'Conta não encontrada.' });
        }
        if (user.passwordHash) {
          if (typeof currentPassword !== 'string' || !verifyPassword(currentPassword, user.passwordHash)) {
            return res.status(401).json({ error: 'Senha atual incorreta.' });
          }
        }
        await logSecurityAudit({
          actorUserId: user.id,
          action: 'privacy.account_anonymized',
          resourceType: 'user',
          resourceId: String(user.id),
          severity: 'warning',
          status: 'success',
          ipAddress: req.ip,
        });
        await anonymizeAndDeleteUserAccount(user.id);
        clearSessionCookie(req, res);
        res.json({
          ok: true,
          message:
            'Sua conta e dados de prompts foram excluídos/anonimizados conforme Art. 18 da LGPD.',
        });
      } catch (error: unknown) {
        res.status(500).json({ error: safePublicError(error, 'Erro ao excluir conta.') });
      }
    }
  );

  // Admin Panel API (strictly protected by requireAuth + requireAdmin)
  app.get('/api/admin/overview', requireAuth, requireAdmin, async (_req: AuthRequest, res: Response) => {
    try {
      await ensureSeeded();
      const [overview, plans, commercial, gateways] = await Promise.all([
        getAdminOverview(),
        listAllPlans(true),
        getEffectiveCommercialSettings(),
        getPaymentGatewayStatus(),
      ]);
      const settings = commercial.rawSettings;
      res.json({
        ...overview,
        plans,
        settings: {
          ai_provider: settings.ai_provider || 'gemini',
          ai_model: settings.ai_model || 'gemini-4-hydrogen',
          enabled_tools: settings.enabled_tools
            ? JSON.parse(settings.enabled_tools)
            : {
                prompt_enhancer: true,
                response_enhancer: true,
                prompt_master: true,
                prompt_analyzer: true,
              },
          pix_key: commercial.pixKey,
          pix_merchant_name: commercial.pixMerchantName,
          pix_merchant_city: commercial.pixMerchantCity,
          instagram_url: commercial.instagramUrl,
          support_email: commercial.supportEmail,
          pro_hero_headline: commercial.proHeroHeadline,
          pro_banner_text: commercial.proBannerText,
          referral_enabled: commercial.referralEnabled,
          referral_reward_description: commercial.referralRewardDescription,
          pix_env_configured: commercial.pixEnvConfigured,
          instagram_env_configured: commercial.instagramEnvConfigured,
        },
        gateways,
      });
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro ao carregar painel admin.') });
    }
  });

  app.post(
    '/api/admin/payments/:id/decision',
    requireAuth,
    requireAdmin,
    writeLimiter,
    async (req: AuthRequest, res: Response) => {
      try {
        const paymentId = Number(req.params.id);
        if (!Number.isInteger(paymentId)) {
          return res.status(400).json({ error: 'ID de pagamento inválido.' });
        }
        const decision = req.body?.decision === 'rejected' ? 'rejected' : 'approved';
        const result = await adminDecidePixPayment(paymentId, decision);
        if (!result) return res.status(404).json({ error: 'Pagamento não encontrado.' });
        await logSecurityAudit({
          actorUserId: req.authUser!.id,
          action: 'admin.payment_decision',
          resourceType: 'payment',
          resourceId: String(paymentId),
          severity: 'info',
          status: 'success',
          ipAddress: req.ip,
          details: { decision },
        });
        res.json({ ok: true, ...result });
      } catch (error: unknown) {
        res.status(500).json({ error: safePublicError(error, 'Erro ao decidir pagamento.') });
      }
    }
  );

  // Admin Security Center, Audit Logs, Backups & Incidents (ANPD 3-business-day SLA)
  app.get('/api/admin/security', requireAuth, requireAdmin, async (_req: AuthRequest, res: Response) => {
    try {
      const data = await getAdminSecurityOverview();
      res.json(data);
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro ao carregar centro de segurança.') });
    }
  });

  app.post(
    '/api/admin/backups/export',
    requireAuth,
    requireAdmin,
    writeLimiter,
    async (req: AuthRequest, res: Response) => {
      try {
        const secret = await ensureAuthSessionSecret();
        const encKey = getBackupEncryptionKey(secret);
        const notes = typeof req.body?.notes === 'string' ? req.body.notes : undefined;
        const snapshot = await createEncryptedBackupSnapshot({
          actorUserId: req.authUser!.id,
          encryptionKey: encKey,
          notes,
        });
        await logSecurityAudit({
          actorUserId: req.authUser!.id,
          action: 'backup.created',
          resourceType: 'backup_record',
          resourceId: String(snapshot.record.id),
          severity: 'info',
          status: 'success',
          ipAddress: req.ip,
          details: { checksumSha256: snapshot.checksumSha256, recordCounts: snapshot.recordCounts },
        });
        res.status(201).json(snapshot);
      } catch (error: unknown) {
        res.status(500).json({ error: safePublicError(error, 'Erro ao gerar backup criptografado.') });
      }
    }
  );

  app.post(
    '/api/admin/backups/:id/verify',
    requireAuth,
    requireAdmin,
    writeLimiter,
    async (req: AuthRequest, res: Response) => {
      try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido.' });
        const notes = typeof req.body?.notes === 'string' ? req.body.notes : undefined;
        const updated = await verifyBackupRecordRestore(id, req.authUser!.id, notes);
        if (!updated) return res.status(404).json({ error: 'Registro de backup não encontrado.' });
        res.json({ record: updated });
      } catch (error: unknown) {
        res.status(500).json({ error: safePublicError(error, 'Erro ao verificar backup.') });
      }
    }
  );

  app.post(
    '/api/admin/incidents',
    requireAuth,
    requireAdmin,
    writeLimiter,
    async (req: AuthRequest, res: Response) => {
      try {
        const {
          title,
          severity = 'medium',
          affectedDataCategories,
          estimatedAffectedUsers = 0,
          summary,
          remediationNotes,
        } = req.body ?? {};
        if (typeof title !== 'string' || title.trim().length < 4) {
          return res.status(400).json({ error: 'Informe o título do incidente.' });
        }
        if (typeof summary !== 'string' || summary.trim().length < 10) {
          return res.status(400).json({ error: 'Descreva o resumo técnico do incidente.' });
        }
        const safeSeverity = ['low', 'medium', 'high', 'critical'].includes(String(severity))
          ? (String(severity) as 'low' | 'medium' | 'high' | 'critical')
          : 'medium';
        const incident = await createSecurityIncidentRecord({
          title,
          severity: safeSeverity,
          affectedDataCategories:
            typeof affectedDataCategories === 'string' && affectedDataCategories.trim()
              ? affectedDataCategories
              : 'Em apuração técnica',
          estimatedAffectedUsers: Number(estimatedAffectedUsers) || 0,
          summary,
          remediationNotes: typeof remediationNotes === 'string' ? remediationNotes : undefined,
          createdByUserId: req.authUser!.id,
        });
        await logSecurityAudit({
          actorUserId: req.authUser!.id,
          action: 'incident.created',
          resourceType: 'security_incident',
          resourceId: String(incident.id),
          severity: safeSeverity === 'critical' ? 'critical' : 'high',
          status: 'success',
          ipAddress: req.ip,
        });
        res.status(201).json({ incident });
      } catch (error: unknown) {
        res.status(500).json({ error: safePublicError(error, 'Erro ao registrar incidente.') });
      }
    }
  );

  app.patch(
    '/api/admin/incidents/:id',
    requireAuth,
    requireAdmin,
    writeLimiter,
    async (req: AuthRequest, res: Response) => {
      try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido.' });
        const { status, remediationNotes, markAnpdNotified, markHoldersNotified } = req.body ?? {};
        const validStatus =
          typeof status === 'string' && ['open', 'investigating', 'contained', 'resolved'].includes(status)
            ? (status as 'open' | 'investigating' | 'contained' | 'resolved')
            : undefined;
        const updated = await updateSecurityIncidentRecord(id, {
          status: validStatus,
          remediationNotes: typeof remediationNotes === 'string' ? remediationNotes : undefined,
          markAnpdNotified: Boolean(markAnpdNotified),
          markHoldersNotified: Boolean(markHoldersNotified),
        });
        if (!updated) return res.status(404).json({ error: 'Incidente não encontrado.' });
        await logSecurityAudit({
          actorUserId: req.authUser!.id,
          action: 'incident.updated',
          resourceType: 'security_incident',
          resourceId: String(id),
          severity: 'info',
          status: 'success',
          ipAddress: req.ip,
          details: { status: validStatus, markAnpdNotified: Boolean(markAnpdNotified) },
        });
        res.json({ incident: updated });
      } catch (error: unknown) {
        res.status(500).json({ error: safePublicError(error, 'Erro ao atualizar incidente.') });
      }
    }
  );

  app.get('/api/admin/coupons', requireAuth, requireAdmin, async (_req: AuthRequest, res: Response) => {
    try {
      const list = await listAllCoupons();
      res.json({ coupons: list });
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro ao listar cupons.') });
    }
  });

  app.post('/api/admin/coupons', requireAuth, requireAdmin, writeLimiter, async (req: AuthRequest, res: Response) => {
    try {
      const {
        code,
        campaignName,
        discountType = 'percent',
        discountValue,
        applicablePlans = 'all',
        maxUses,
        expiresAt,
        isActive = true,
      } = req.body ?? {};
      if (typeof code !== 'string' || code.trim().length < 3) {
        return res.status(400).json({ error: 'Código do cupom deve ter pelo menos 3 caracteres.' });
      }
      if (typeof campaignName !== 'string' || !campaignName.trim()) {
        return res.status(400).json({ error: 'Informe o nome da campanha.' });
      }
      const numericVal = Math.round(Number(discountValue) || 0);
      if (numericVal <= 0) {
        return res.status(400).json({ error: 'Informe um valor de desconto positivo.' });
      }
      const parsedMaxUses =
        maxUses !== null && maxUses !== undefined && maxUses !== ''
          ? Math.max(1, Math.round(Number(maxUses)))
          : null;
      const parsedExpiresAt =
        typeof expiresAt === 'string' && expiresAt.trim() ? new Date(expiresAt) : null;

      const created = await createCoupon({
        code,
        campaignName,
        discountType: discountType === 'fixed_cents' ? 'fixed_cents' : 'percent',
        discountValue: numericVal,
        applicablePlans: typeof applicablePlans === 'string' ? applicablePlans : 'all',
        maxUses: parsedMaxUses,
        expiresAt:
          parsedExpiresAt && !Number.isNaN(parsedExpiresAt.getTime()) ? parsedExpiresAt : null,
        isActive: isActive !== false,
      });
      res.status(201).json({ coupon: created });
    } catch (error: unknown) {
      res.status(400).json({ error: safePublicError(error, 'Erro ao criar cupom.') });
    }
  });

  app.patch('/api/admin/coupons/:id', requireAuth, requireAdmin, writeLimiter, async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido.' });
      const body = req.body ?? {};
      const updated = await updateCoupon(id, {
        campaignName: typeof body.campaignName === 'string' ? body.campaignName : undefined,
        discountType:
          body.discountType === 'fixed_cents' || body.discountType === 'percent'
            ? body.discountType
            : undefined,
        discountValue:
          body.discountValue !== undefined ? Number(body.discountValue) : undefined,
        applicablePlans:
          typeof body.applicablePlans === 'string' ? body.applicablePlans : undefined,
        maxUses:
          body.maxUses === null
            ? null
            : body.maxUses !== undefined && body.maxUses !== ''
              ? Number(body.maxUses)
              : undefined,
        isActive: typeof body.isActive === 'boolean' ? body.isActive : undefined,
      });
      if (!updated) return res.status(404).json({ error: 'Cupom não encontrado.' });
      res.json({ coupon: updated });
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro ao atualizar cupom.') });
    }
  });

  app.delete('/api/admin/coupons/:id', requireAuth, requireAdmin, writeLimiter, async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido.' });
      const deleted = await deleteCoupon(id);
      if (!deleted) return res.status(404).json({ error: 'Cupom não encontrado.' });
      res.json({ ok: true });
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro ao remover cupom.') });
    }
  });

  app.put('/api/admin/plans/:slug', requireAuth, requireAdmin, writeLimiter, async (req: AuthRequest, res: Response) => {
    try {
      const slug = req.params.slug;
      if (!['starter', 'pro', 'studio'].includes(slug)) {
        return res.status(400).json({ error: 'Slug de plano inválido.' });
      }
      const body = req.body ?? {};
      const validToolIds = new Set(ALL_TOOLS.map((t) => t.id));
      const allowedTools = Array.isArray(body.allowedTools)
        ? (body.allowedTools.filter((id: unknown) =>
            validToolIds.has(id as ToolId)
          ) as ToolId[])
        : (['prompt_enhancer'] as ToolId[]);

      const updated = await upsertPlan({
        slug,
        name: String(body.name || slug).trim().slice(0, 60),
        tagline: String(body.tagline || '').trim().slice(0, 220),
        monthlyPriceCents: Math.max(0, Math.round(Number(body.monthlyPriceCents) || 0)),
        annualMonthlyPriceCents: Math.max(
          0,
          Math.round(Number(body.annualMonthlyPriceCents) || 0)
        ),
        monthlyLimit: Math.max(1, Math.round(Number(body.monthlyLimit) || 25)),
        historyRetentionDays: Math.max(1, Math.round(Number(body.historyRetentionDays) || 30)),
        allowedTools: allowedTools.length > 0 ? allowedTools : ['prompt_enhancer'],
        features: Array.isArray(body.features)
          ? body.features.map((f: unknown) => String(f).trim()).filter(Boolean).slice(0, 12)
          : [],
        isRecommended: Boolean(body.isRecommended),
        isActive: body.isActive !== false,
      });
      await logSecurityAudit({
        actorUserId: req.authUser!.id,
        action: 'admin.plan_updated',
        resourceType: 'plan',
        resourceId: slug,
        severity: 'info',
        status: 'success',
        ipAddress: req.ip,
      });
      res.json({ plan: updated });
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro ao atualizar plano.') });
    }
  });

  app.patch('/api/admin/users/:id', requireAuth, requireAdmin, writeLimiter, async (req: AuthRequest, res: Response) => {
    try {
      const targetUserId = Number(req.params.id);
      if (!Number.isInteger(targetUserId)) {
        return res.status(400).json({ error: 'ID de usuário inválido.' });
      }
      const { planSlug, subscriptionStatus, role } = req.body ?? {};
      const targetPlan = await getPlanBySlug(String(planSlug || 'starter'));
      if (!targetPlan) {
        return res.status(400).json({ error: 'Plano informado não existe.' });
      }
      if (!isValidSubscriptionStatus(String(subscriptionStatus || 'active'))) {
        return res.status(400).json({ error: 'Status de assinatura inválido.' });
      }
      if (role !== undefined && !isValidUserRole(String(role))) {
        return res.status(400).json({ error: 'Permissão de usuário inválida.' });
      }

      const existingTarget = await getUserById(targetUserId);
      if (!existingTarget) return res.status(404).json({ error: 'Usuário não encontrado.' });

      if (existingTarget.role === 'admin' && role === 'user') {
        const adminCount = await countAdminUsers();
        if (adminCount <= 1) {
          return res.status(400).json({
            error: 'Não é possível remover a permissão do único administrador ativo da plataforma.',
          });
        }
      }

      const updated = await adminUpdateUserSubscription({
        targetUserId,
        planSlug: targetPlan.slug,
        subscriptionStatus: String(subscriptionStatus || 'active'),
        role: typeof role === 'string' ? role : undefined,
      });
      if (!updated) return res.status(404).json({ error: 'Usuário não encontrado.' });

      if (role === 'user' && existingTarget.role === 'admin') {
        await revokeAllUserSessions(targetUserId);
      }

      await logSecurityAudit({
        actorUserId: req.authUser!.id,
        action: 'admin.user_updated',
        resourceType: 'user',
        resourceId: String(targetUserId),
        severity: role && role !== existingTarget.role ? 'high' : 'info',
        status: 'success',
        ipAddress: req.ip,
        details: { planSlug: targetPlan.slug, subscriptionStatus, role },
      });

      res.json({ user: toSafeUser(updated) });
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro ao atualizar usuário.') });
    }
  });

  app.patch('/api/admin/support/:id', requireAuth, requireAdmin, writeLimiter, async (req: AuthRequest, res: Response) => {
    try {
      const ticketId = Number(req.params.id);
      if (!Number.isInteger(ticketId)) {
        return res.status(400).json({ error: 'ID de chamado inválido.' });
      }
      const { status = 'in_progress', adminReply } = req.body ?? {};
      if (!['open', 'in_progress', 'resolved'].includes(String(status))) {
        return res.status(400).json({ error: 'Status de chamado inválido.' });
      }
      const updated = await adminUpdateSupportTicket({
        ticketId,
        status: String(status),
        adminReply: typeof adminReply === 'string' ? adminReply : undefined,
      });
      if (!updated) return res.status(404).json({ error: 'Chamado não encontrado.' });
      res.json({ ticket: updated });
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro ao atualizar chamado.') });
    }
  });

  app.put('/api/admin/settings', requireAuth, requireAdmin, writeLimiter, async (req: AuthRequest, res: Response) => {
    try {
      const {
        ai_provider,
        ai_model,
        enabled_tools,
        pix_key,
        pix_merchant_name,
        pix_merchant_city,
        instagram_url,
        support_email,
        pro_hero_headline,
        pro_banner_text,
        referral_enabled,
        referral_reward_description,
      } = req.body ?? {};

      if (typeof instagram_url === 'string' && instagram_url.trim()) {
        if (!validateSafeHttpUrl(instagram_url.trim())) {
          return res.status(400).json({
            error: 'URL do Instagram inválida. Informe um link HTTP ou HTTPS seguro.',
          });
        }
      }
      if (typeof support_email === 'string' && support_email.trim() && !validateEmail(support_email)) {
        return res.status(400).json({ error: 'E-mail de suporte inválido.' });
      }

      if (typeof ai_provider === 'string' && ['gemini'].includes(ai_provider)) {
        await setSetting('ai_provider', ai_provider);
      }
      if (
        typeof ai_model === 'string' &&
        ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'].includes(ai_model)
      ) {
        await setSetting('ai_model', ai_model);
      }
      if (enabled_tools && typeof enabled_tools === 'object') {
        const sanitizedTools: Record<string, boolean> = {};
        for (const key of ALLOWLISTED_TOOL_KEYS) {
          if (key in (enabled_tools as Record<string, unknown>)) {
            sanitizedTools[key] = Boolean((enabled_tools as Record<string, unknown>)[key]);
          } else {
            sanitizedTools[key] = true;
          }
        }
        await setSetting('enabled_tools', JSON.stringify(sanitizedTools));
      }
      if (typeof pix_key === 'string') {
        await setSetting('pix_key', pix_key.trim().slice(0, 140));
      }
      if (typeof pix_merchant_name === 'string') {
        await setSetting(
          'pix_merchant_name',
          (pix_merchant_name.trim() || 'DAXSITES').slice(0, 40)
        );
      }
      if (typeof pix_merchant_city === 'string') {
        await setSetting(
          'pix_merchant_city',
          (pix_merchant_city.trim() || 'SAO PAULO').slice(0, 30)
        );
      }
      if (typeof instagram_url === 'string') {
        await setSetting('instagram_url', instagram_url.trim().slice(0, 200));
      }
      if (typeof support_email === 'string') {
        await setSetting('support_email', support_email.trim().slice(0, 140));
      }
      if (typeof pro_hero_headline === 'string') {
        await setSetting('pro_hero_headline', pro_hero_headline.trim().slice(0, 180));
      }
      if (typeof pro_banner_text === 'string') {
        await setSetting('pro_banner_text', pro_banner_text.trim().slice(0, 500));
      }
      if (typeof referral_enabled === 'boolean') {
        await setSetting('referral_enabled', referral_enabled ? 'true' : 'false');
      }
      if (typeof referral_reward_description === 'string') {
        await setSetting(
          'referral_reward_description',
          referral_reward_description.trim().slice(0, 300)
        );
      }
      await logSecurityAudit({
        actorUserId: req.authUser!.id,
        action: 'admin.settings_updated',
        resourceType: 'system_settings',
        severity: 'info',
        status: 'success',
        ipAddress: req.ip,
      });
      res.json({ ok: true });
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro ao atualizar configurações.') });
    }
  });

  // Tool Feedback (User ratings on DAX AI Engine & Creator Sites)
  app.post('/api/feedback', requireAuth, writeLimiter, async (req: AuthRequest, res: Response) => {
    try {
      const { tool, rating, comment, generationId } = req.body ?? {};
      const parsedRating = Number(rating);
      if (!Number.isInteger(parsedRating) || parsedRating < 1 || parsedRating > 5) {
        return res.status(400).json({ error: 'Informe uma avaliação entre 1 e 5 estrelas.' });
      }
      const allowedTools = [
        'prompt_enhancer',
        'response_enhancer',
        'prompt_master',
        'prompt_analyzer',
        'creator_sites',
        'dax_assistant',
      ];
      const safeTool = allowedTools.includes(String(tool)) ? String(tool) : 'prompt_enhancer';
      const parsedGenId =
        generationId !== undefined && generationId !== null && Number.isInteger(Number(generationId))
          ? Number(generationId)
          : null;

      const created = await createToolFeedback({
        userId: req.authUser!.id,
        generationId: parsedGenId,
        tool: safeTool,
        rating: parsedRating,
        comment: typeof comment === 'string' ? comment : undefined,
      });

      res.status(201).json({ feedback: created });
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro ao registrar avaliação.') });
    }
  });

  // Creator Sites (Studio Exclusive Website Studio)
  app.get('/api/creator-sites', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const allowed = canUseCreatorSites(req.authUser!.planSlug);
      if (!allowed) {
        return res.json({ allowed: false, sites: [] });
      }
      const sites = await listUserCreatorSites(req.authUser!.id);
      res.json({ allowed: true, sites });
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro ao listar sites do Creator Sites.') });
    }
  });

  app.post('/api/creator-sites/generate', requireAuth, aiLimiter, async (req: AuthRequest, res: Response) => {
    try {
      if (!canUseCreatorSites(req.authUser!.planSlug)) {
        return res.status(403).json({
          error: 'O Creator Sites é exclusivo do plano Studio. Faça upgrade para criar e publicar sites completos com IA.',
        });
      }
      const {
        prompt,
        templateType = 'saas_landing',
        brandName,
        primaryColor,
        targetAudience,
        visualStyle,
        selectedFeatures,
      } = req.body ?? {};
      const cleanPrompt = typeof prompt === 'string' ? prompt.trim() : '';
      if (cleanPrompt.length < 12) {
        return res.status(400).json({
          error: 'Descreva o site desejado com pelo menos 12 caracteres para gerar a estrutura completa.',
        });
      }

      const cleanFeatures = Array.isArray(selectedFeatures)
        ? selectedFeatures
            .filter((item): item is string => typeof item === 'string')
            .map((item) => item.trim().slice(0, 60))
            .filter(Boolean)
            .slice(0, 8)
        : undefined;

      const freshUser = await resetUserMonthlyUsageIfDue(req.authUser!.id);
      const user = freshUser ?? req.authUser!;
      const plan = await getPlanBySlug(user.planSlug);
      if (!plan) {
        return res.status(500).json({ error: 'Configuração de plano não encontrada.' });
      }

      const reserved = await reserveUserUsage(user.id, 1, plan.monthlyLimit);
      if (!reserved) {
        return res.status(429).json({
          error: `Você atingiu o limite de ${plan.monthlyLimit} execuções mensais do seu plano.`,
        });
      }

      try {
        const aiResult = await generateCreatorSiteWithAi({
          prompt: cleanPrompt.slice(0, 3500),
          templateType: String(templateType),
          brandName: typeof brandName === 'string' ? brandName.trim().slice(0, 80) : undefined,
          primaryColor: typeof primaryColor === 'string' ? primaryColor.trim().slice(0, 30) : undefined,
          targetAudience:
            typeof targetAudience === 'string' ? targetAudience.trim().slice(0, 120) : undefined,
          visualStyle:
            typeof visualStyle === 'string' ? visualStyle.trim().slice(0, 50) : undefined,
          selectedFeatures: cleanFeatures,
          userId: user.id,
        });

        const site = await createCreatorSiteWithVersion({
          userId: user.id,
          title: aiResult.title,
          description: aiResult.description,
          templateType: String(templateType),
          promptUsed: cleanPrompt,
          entryFile: aiResult.entryFile,
          files: aiResult.files,
        });

        await createUserNotification({
          userId: user.id,
          type: 'success',
          title: `Site "${site.title}" criado no Studio`,
          message: `${site.files.length} arquivos gerados e prontos para preview ao vivo e exportação ZIP.`,
          actionTab: 'creator_sites',
        });

        res.status(201).json({
          site,
          summary: aiResult.summary,
          modelUsed: aiResult.modelUsed,
          latencyMs: aiResult.latencyMs,
          usage: {
            monthlyUsageCount: reserved.monthlyUsageCount,
            monthlyLimit: plan.monthlyLimit,
          },
        });
      } catch (genError: unknown) {
        await releaseUserUsage(user.id, 1);
        throw genError;
      }
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro ao gerar site com Creator Sites.') });
    }
  });

  app.post('/api/creator-sites/:id/edit', requireAuth, aiLimiter, async (req: AuthRequest, res: Response) => {
    try {
      if (!canUseCreatorSites(req.authUser!.planSlug)) {
        return res.status(403).json({
          error: 'Recurso exclusivo do plano Studio.',
        });
      }
      const siteId = Number(req.params.id);
      if (!Number.isInteger(siteId)) {
        return res.status(400).json({ error: 'ID de projeto inválido.' });
      }
      const existing = await getUserCreatorSiteById(req.authUser!.id, siteId);
      if (!existing) {
        return res.status(404).json({ error: 'Site não encontrado.' });
      }

      const cleanInstruction =
        typeof req.body?.instruction === 'string' ? req.body.instruction.trim() : '';
      if (cleanInstruction.length < 6) {
        return res.status(400).json({
          error: 'Descreva a alteração desejada com pelo menos 6 caracteres.',
        });
      }

      const freshUser = await resetUserMonthlyUsageIfDue(req.authUser!.id);
      const user = freshUser ?? req.authUser!;
      const plan = await getPlanBySlug(user.planSlug);
      if (!plan) {
        return res.status(500).json({ error: 'Configuração de plano não encontrada.' });
      }

      const reserved = await reserveUserUsage(user.id, 1, plan.monthlyLimit);
      if (!reserved) {
        return res.status(429).json({
          error: `Você atingiu o limite de ${plan.monthlyLimit} execuções mensais.`,
        });
      }

      try {
        const aiResult = await editCreatorSiteWithAi({
          instruction: cleanInstruction.slice(0, 2500),
          title: existing.title,
          currentFiles: existing.files,
          userId: user.id,
        });

        const updated = await updateCreatorSiteWithVersion({
          userId: user.id,
          siteId,
          description: aiResult.description,
          files: aiResult.files,
          promptUsed: cleanInstruction,
          versionLabel: cleanInstruction.slice(0, 80),
          saveVersion: true,
        });

        res.json({
          site: updated,
          summary: aiResult.summary,
          modelUsed: aiResult.modelUsed,
          latencyMs: aiResult.latencyMs,
          usage: {
            monthlyUsageCount: reserved.monthlyUsageCount,
            monthlyLimit: plan.monthlyLimit,
          },
        });
      } catch (editError: unknown) {
        await releaseUserUsage(user.id, 1);
        throw editError;
      }
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro ao editar site com IA.') });
    }
  });

  app.patch('/api/creator-sites/:id', requireAuth, writeLimiter, async (req: AuthRequest, res: Response) => {
    try {
      if (!canUseCreatorSites(req.authUser!.planSlug)) {
        return res.status(403).json({ error: 'Recurso exclusivo do plano Studio.' });
      }
      const siteId = Number(req.params.id);
      if (!Number.isInteger(siteId)) {
        return res.status(400).json({ error: 'ID de projeto inválido.' });
      }

      const { title, description, published, files, saveVersion, versionLabel } = req.body ?? {};
      let sanitizedFiles: CreatorSiteFile[] | undefined;
      if (Array.isArray(files)) {
        sanitizedFiles = [];
        for (const item of files.slice(0, 14)) {
          if (!item || typeof item !== 'object') continue;
          const safePath = sanitizeSitePath(String((item as Record<string, unknown>).path ?? ''));
          if (!safePath) continue;
          const rawContent = String((item as Record<string, unknown>).content ?? '').slice(0, 120_000);
          const lang = detectFileLanguage(safePath);
          sanitizedFiles.push({
            path: safePath,
            language: lang,
            content: lang === 'html' ? sanitizeGeneratedHtml(rawContent) : rawContent,
          });
        }
        if (sanitizedFiles.length === 0) {
          return res.status(400).json({ error: 'Inclua ao menos um arquivo válido no projeto.' });
        }
      }

      const updated = await updateCreatorSiteWithVersion({
        userId: req.authUser!.id,
        siteId,
        title: typeof title === 'string' ? title : undefined,
        description: typeof description === 'string' ? description : undefined,
        published: typeof published === 'boolean' ? published : undefined,
        files: sanitizedFiles,
        saveVersion: Boolean(saveVersion && sanitizedFiles),
        versionLabel: typeof versionLabel === 'string' ? versionLabel : 'Edição manual no editor',
      });

      if (!updated) {
        return res.status(404).json({ error: 'Site não encontrado.' });
      }
      res.json({ site: updated });
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro ao salvar alterações do site.') });
    }
  });

  app.get('/api/creator-sites/:id/versions', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      if (!canUseCreatorSites(req.authUser!.planSlug)) {
        return res.status(403).json({ error: 'Recurso exclusivo do plano Studio.' });
      }
      const siteId = Number(req.params.id);
      if (!Number.isInteger(siteId)) {
        return res.status(400).json({ error: 'ID inválido.' });
      }
      const versions = await listCreatorSiteVersions(req.authUser!.id, siteId);
      res.json({ versions });
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro ao listar versões do site.') });
    }
  });

  app.post(
    '/api/creator-sites/:id/versions/:versionId/restore',
    requireAuth,
    writeLimiter,
    async (req: AuthRequest, res: Response) => {
      try {
        if (!canUseCreatorSites(req.authUser!.planSlug)) {
          return res.status(403).json({ error: 'Recurso exclusivo do plano Studio.' });
        }
        const siteId = Number(req.params.id);
        const versionId = Number(req.params.versionId);
        if (!Number.isInteger(siteId) || !Number.isInteger(versionId)) {
          return res.status(400).json({ error: 'Identificadores inválidos.' });
        }
        const restored = await restoreCreatorSiteVersion(req.authUser!.id, siteId, versionId);
        if (!restored) {
          return res.status(404).json({ error: 'Versão não encontrada.' });
        }
        res.json({ site: restored });
      } catch (error: unknown) {
        res.status(500).json({ error: safePublicError(error, 'Erro ao restaurar versão.') });
      }
    }
  );

  app.get('/api/creator-sites/:id/export.zip', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      if (!canUseCreatorSites(req.authUser!.planSlug)) {
        return res.status(403).json({ error: 'Exportação ZIP exclusiva do plano Studio.' });
      }
      const siteId = Number(req.params.id);
      if (!Number.isInteger(siteId)) {
        return res.status(400).json({ error: 'ID inválido.' });
      }
      const site = await getUserCreatorSiteById(req.authUser!.id, siteId);
      if (!site) {
        return res.status(404).json({ error: 'Site não encontrado.' });
      }
      const archiveBytes = createZipArchive(
        site.files.map((f) => ({
          name: f.path,
          content: f.content,
          modifiedAt: site.updatedAt ? new Date(site.updatedAt) : new Date(),
        }))
      );
      const fileSlug = slugifySiteTitle(site.title);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${fileSlug}.zip"`);
      res.send(Buffer.from(archiveBytes));
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro ao gerar arquivo ZIP.') });
    }
  });

  app.delete('/api/creator-sites/:id', requireAuth, writeLimiter, async (req: AuthRequest, res: Response) => {
    try {
      if (!canUseCreatorSites(req.authUser!.planSlug)) {
        return res.status(403).json({ error: 'Recurso exclusivo do plano Studio.' });
      }
      const siteId = Number(req.params.id);
      if (!Number.isInteger(siteId)) {
        return res.status(400).json({ error: 'ID inválido.' });
      }
      const deleted = await deleteUserCreatorSite(req.authUser!.id, siteId);
      if (!deleted) {
        return res.status(404).json({ error: 'Site não encontrado.' });
      }
      res.json({ ok: true });
    } catch (error: unknown) {
      res.status(500).json({ error: safePublicError(error, 'Erro ao excluir site.') });
    }
  });

  // Public Sandboxed Preview Route for Published Creator Sites (/s/:slug)
  app.get('/s/:slug', async (req: Request, res: Response) => {
    try {
      const slug = String(req.params.slug || '').trim().slice(0, 80);
      if (!slug || !/^[a-z0-9-]+$/i.test(slug)) {
        return res.status(404).send('Site não encontrado.');
      }
      const site = await getPublishedCreatorSiteBySlug(slug);
      if (!site) {
        return res
          .status(404)
          .send(
            '<!doctype html><html lang="pt-BR"><body style="margin:0;font-family:\'Plus Jakarta Sans\',system-ui,sans-serif;background:#070b14;color:#e2e8f0;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:24px;"><div style="max-width:420px;text-align:center;"><h1 style="font-size:20px;margin-bottom:8px;">Preview não publicado</h1><p style="color:#94a3b8;font-size:14px;">Este projeto ainda não foi publicado pelo autor no Creator Sites do DAXSites Studio.</p></div></body></html>'
          );
      }

      const requestedPage =
        typeof req.query.page === 'string' ? sanitizeSitePath(req.query.page) || 'index.html' : 'index.html';
      const compiledHtml = buildSandboxedSitePreviewHtml(site.files, requestedPage);

      // Strict CSP sandbox (without allow-same-origin) ensures opaque origin isolation
      res.setHeader(
        'Content-Security-Policy',
        "sandbox allow-scripts; default-src 'self' 'unsafe-inline' data: https://fonts.googleapis.com https://fonts.gstatic.com; img-src 'self' data: https:; connect-src 'none'; object-src 'none'; base-uri 'none';"
      );
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Referrer-Policy', 'no-referrer');
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(compiledHtml);
    } catch (error: unknown) {
      res.status(500).send(safePublicError(error, 'Erro ao renderizar preview.'));
    }
  });

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}

createApp()
  .then((app) => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`daxSites server listening on http://0.0.0.0:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Failed to start daxSites server:', err);
    process.exit(1);
  });
