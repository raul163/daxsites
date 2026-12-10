import crypto from 'node:crypto';
import { Request, Response, NextFunction } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';
import {
  parseCookies,
  validateCsrfRequest,
  verifySessionToken,
} from '../domain/security.ts';
import {
  getOrCreateFirebaseUser,
  getSetting,
  getUserById,
  logSecurityAudit,
  setSetting,
  validateActiveUserSession,
} from '../db/repository.ts';

export const SESSION_COOKIE_NAME = 'daxsites_session';

let fallbackSecret: string | null = null;
let pendingSecretInit: Promise<string> | null = null;

export async function ensureAuthSessionSecret(): Promise<string> {
  const envSecret = process.env.AUTH_SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    fallbackSecret = envSecret;
    return envSecret;
  }
  if (fallbackSecret) return fallbackSecret;
  if (pendingSecretInit) return pendingSecretInit;

  pendingSecretInit = (async () => {
    try {
      const stored = await getSetting('auth_session_secret');
      if (stored && stored.trim().length >= 32) {
        fallbackSecret = stored.trim();
        return fallbackSecret;
      }
      const generated = crypto.randomBytes(32).toString('hex');
      await setSetting('auth_session_secret', generated);
      fallbackSecret = generated;
      return generated;
    } catch {
      if (!fallbackSecret) {
        fallbackSecret = crypto.randomBytes(32).toString('hex');
      }
      return fallbackSecret;
    } finally {
      pendingSecretInit = null;
    }
  })();

  return pendingSecretInit;
}

export function getBackupEncryptionKey(sessionSecret: string): string {
  const envKey = process.env.BACKUP_ENCRYPTION_KEY?.trim();
  if (envKey && envKey.length >= 16) return envKey;
  return `daxsites_bk_${sessionSecret}`;
}

export function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string' && proto.toLowerCase().includes('https')) return true;
  return false;
}

export function setSessionCookie(
  req: Request,
  res: Response,
  token: string,
  ttlSeconds = 60 * 60 * 24 * 30
) {
  const secure = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${ttlSeconds}`,
    secure ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (secure) {
    parts.push('Secure', 'Partitioned');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(req: Request, res: Response) {
  const secure = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
    secure ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (secure) {
    parts.push('Secure', 'Partitioned');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function extractRequestToken(req: Request): {
  token: string | null;
  source: 'bearer' | 'cookie' | null;
} {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (token) return { token, source: 'bearer' };
  }
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken && cookieToken.trim()) {
    return { token: cookieToken.trim(), source: 'cookie' };
  }
  return { token: null, source: null };
}

export interface AuthenticatedUser {
  id: number;
  uid: string;
  email: string;
  name: string;
  role: string;
  planSlug: string;
  sessionJti?: string;
}

export interface AuthRequest extends Request {
  authUser?: AuthenticatedUser;
  rawBody?: string;
}

export async function requireAuth(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  const { token } = extractRequestToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Não autorizado: sessão ausente.' });
  }

  const secret = await ensureAuthSessionSecret();
  const sessionPayload = verifySessionToken(token, secret);
  if (sessionPayload) {
    if (!sessionPayload.jti) {
      return res.status(401).json({ error: 'Sessão antiga invalidada. Faça login novamente.' });
    }
    try {
      const [activeSession, dbUser] = await Promise.all([
        validateActiveUserSession(sessionPayload.userId, sessionPayload.jti),
        getUserById(sessionPayload.userId),
      ]);
      if (!activeSession || !dbUser || dbUser.deletedAt) {
        return res.status(401).json({ error: 'Sessão expirada, revogada ou conta encerrada.' });
      }
      req.authUser = {
        id: dbUser.id,
        uid: dbUser.uid,
        email: dbUser.email,
        name: dbUser.name,
        role: dbUser.role,
        planSlug: dbUser.planSlug,
        sessionJti: sessionPayload.jti,
      };
      return next();
    } catch {
      return res.status(500).json({ error: 'Erro ao validar sessão do usuário.' });
    }
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = decoded.email || `${decoded.uid}@firebase.local`;
    const dbUser = await getOrCreateFirebaseUser({
      uid: decoded.uid,
      email,
      name: decoded.name,
      avatarUrl: decoded.picture,
      emailVerified: decoded.email_verified,
    });
    if (dbUser.deletedAt) {
      return res.status(401).json({ error: 'Esta conta foi encerrada.' });
    }
    req.authUser = {
      id: dbUser.id,
      uid: dbUser.uid,
      email: dbUser.email,
      name: dbUser.name,
      role: dbUser.role,
      planSlug: dbUser.planSlug,
    };
    return next();
  } catch {
    return res.status(401).json({ error: 'Não autorizado: sessão inválida ou expirada.' });
  }
}

export function requireAdmin(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  if (!req.authUser) {
    return res.status(401).json({ error: 'Autenticação obrigatória.' });
  }
  if (req.authUser.role !== 'admin') {
    void logSecurityAudit({
      actorUserId: req.authUser.id,
      action: 'admin.access_denied',
      resourceType: 'admin_api',
      resourceId: req.originalUrl,
      severity: 'high',
      status: 'denied',
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return res.status(403).json({ error: 'Acesso restrito a administradores autorizados.' });
  }
  return next();
}

export function csrfProtectionMiddleware(req: Request, res: Response, next: NextFunction) {
  if (!req.path.startsWith('/api/')) return next();
  if (req.path.startsWith('/api/webhooks/')) return next();

  const { source } = extractRequestToken(req);
  if (source !== 'cookie') {
    return next();
  }

  const host = (req.headers['x-forwarded-host'] as string | undefined) || req.get('host');
  const valid = validateCsrfRequest({
    method: req.method,
    origin: req.headers.origin,
    referer: req.headers.referer,
    host,
    requestedWith: req.headers['x-requested-with'] as string | undefined,
    hasBearerAuth: Boolean(req.headers.authorization?.startsWith('Bearer ')),
    configuredOriginsCsv: process.env.ALLOWED_ORIGINS,
    appUrl: process.env.APP_URL,
    isProduction: process.env.NODE_ENV === 'production',
  });

  if (!valid) {
    void logSecurityAudit({
      action: 'security.csrf_blocked',
      resourceType: 'api',
      resourceId: req.originalUrl,
      severity: 'high',
      status: 'denied',
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
      details: { origin: req.headers.origin || null },
    });
    return res.status(403).json({
      error: 'Requisição bloqueada pela verificação de origem e proteção CSRF.',
    });
  }

  return next();
}

export function createRateLimiter(options: { windowMs: number; max: number }) {
  const buckets = new Map<string, { count: number; resetAt: number }>();

  return (req: Request, res: Response, next: NextFunction) => {
    const ip =
      (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
      req.ip ||
      'unknown';
    const now = Date.now();
    const existing = buckets.get(ip);

    if (buckets.size > 10000) {
      for (const [key, entry] of buckets.entries()) {
        if (entry.resetAt < now) buckets.delete(key);
      }
    }

    if (!existing || existing.resetAt < now) {
      buckets.set(ip, { count: 1, resetAt: now + options.windowMs });
      return next();
    }

    if (existing.count >= options.max) {
      return res.status(429).json({
        error: 'Muitas requisições em pouco tempo. Aguarde alguns instantes e tente novamente.',
      });
    }

    existing.count += 1;
    return next();
  };
}
