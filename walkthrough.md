# Security Summary

**Reviewed Files**: 28
**Issues Resolved**: 17

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Admin Privilege Escalation | `server.ts` | 1159 | Open bootstrap claim remained reachable if `admin_passcode_hash` and `ADMIN_PASSCODE` were unset even when admins already existed. | High | Fixed | Enforced `countAdminUsers()` guard in `GET /api/admin/bootstrap-status` and `POST /api/admin/claim`, rejecting open claims with `403` when an admin exists and logging `admin.claim_denied`. |
| Wildcard CORS & CSRF Origins | `src/domain/security.ts` | 244 | `isAllowedCorsOrigin` accepted any `.run.app` or `.aistudio.google.com` origin and any `localhost` origin regardless of environment. | High | Fixed | Removed blanket cloud wildcards and restricted origins to exact `requestHost`, configured `APP_URL`, `ALLOWED_ORIGINS`, and development-only localhost when `!isProduction`. |
| AI Quota & Payment Activation Races | `src/db/repository.ts` | 529, 1083 | Concurrent AI calls could bypass monthly limits before usage incremented, and concurrent webhooks lacked atomic conditional payment claiming inside one transaction. | High | Fixed | Added atomic conditional `reserveUserUsage` / `releaseUserUsage` around Gemini execution and wrapped `activateSubscriptionFromPayment` in `db.transaction` with `WHERE status <> 'approved'`. |
| Optional Session Revocation Check | `server.ts` | 168 | `resolveOptionalUserId` accepted signed cookies without verifying active `user_sessions` records or soft-deleted account state. | Medium | Fixed | Added `jti` verification, `validateActiveUserSession`, and `!dbUser.deletedAt` enforcement in `resolveOptionalUserId`. |
| Password Hashing CPU DoS | `src/domain/security.ts` | 12 | `scryptSync` accepted arbitrarily long passwords without an upper length bound. | Medium | Fixed | Added `MAX_PASSWORD_LENGTH = 128` enforced before `scryptSync` in `hashPassword`, `verifyPassword`, `validatePasswordStrength`, and auth endpoints. |
| Unvalidated Host Header Usage | `src/domain/security.ts` | 236 | Raw `Host` headers were interpolated into HTTPS redirects and Stripe checkout return URLs. | Medium | Fixed | Added `sanitizeHostHeader` validation (`/^[a-z0-9.-]+(?::\d{1,5})?$/i`) rejecting malformed or injected host values. |
| Vite Dev Server File Exposure | `vite.config.ts` | 23 | Vite dev server lacked `server.fs.deny` protections for server code, database schemas, and `.env*` files. | Medium | Fixed | Enabled `server.fs.strict: true` and denied `.env`, `.env.*`, `*.pem`, `*.key`, `.git`, `server.ts`, `src/db/**`, and `src/lib/firebase-admin.ts`. |
| Prompt Delimiter Breakout & Error Leaks | `src/domain/aiPrompts.ts`, `server.ts` | 98 | User text containing `"""` could break prompt delimiters, and several catch handlers leaked raw `error.message` strings or missed webhook/admin rate limiters. | Medium | Fixed | Added `sanitizeUntrustedDelimiters` + `PROMPT_INJECTION_GUARD_RULE`, `webhookLimiter`, `writeLimiter` on admin mutations, and `safePublicError(...)` across `500`/`502`/`503` catch blocks. |
| Browser Session Token Storage | `src/context/AuthContext.tsx` | 200 | Session tokens were persisted in browser `localStorage`, readable by page scripts and impossible to revoke server-side. | High | Fixed | Migrated to server-issued `HttpOnly` session cookies (`daxsites_session`) backed by SHA-256 `user_sessions` hashes with logout revocation. |
| Cross-Tenant Project Collection Access | `src/db/repository.ts` | 725 | Updating or creating projects with `collectionId` did not verify ownership of the target collection. | High | Fixed | Enforced user ownership checks in `createUserProject` and `updateUserProject` and returned `403` on foreign collection references. |
| Missing Origin & Request Forgery Protection | `src/middleware/auth.ts` | 226 | Cookie-authenticated mutations lacked origin verification and anti-CSRF checks. | High | Fixed | Added `csrfProtectionMiddleware` validating `Origin`/`Referer` and `X-Requested-With` on cookie-backed mutations. |
| Brute-Force Lockout & Single-Factor Admin Risk | `server.ts` | 493 | Login lacked account lockout throttling and TOTP 2FA protection. | High | Fixed | Added 5-attempt 15-minute lockouts and encrypted AES-256-GCM TOTP 2FA flows. |
| Payment Webhook Replay & Coupon Races | `src/db/repository.ts` | 1500 | Repeated Pix/Stripe webhook deliveries and coupon redemptions lacked strict idempotency and atomic caps. | High | Fixed | Added `processed_webhook_events`, atomic `usedCount < maxUses` updates, and strict `<= 1` centavo discrepancy tolerance. |
| Unverified Email Token Expiry | `src/db/repository.ts` | 350 | Email verification tokens lacked expiration timestamps. | Medium | Fixed | Added 24-hour `verification_expires_at` checks. |
| Sensitive Data in Prompts & Missing LGPD/Backup Controls | `src/domain/compliance.ts`, `server.ts` | 132 | Users could paste CPF/API keys into prompts without warning, and encrypted backup/LGPD workflows were absent. | Medium | Fixed | Added prompt redaction scanner, `/api/privacy/*` data export & anonymization, AES-256-GCM encrypted backup export/verify, and ANPD 3-business-day incident tracking in `DAX Security Center`. |
| Creator Sites HTML Event & Model Fallback Hardening | `src/domain/creatorSites.ts`, `src/services/aiEngine.ts` | 116 | `sanitizeGeneratedHtml` left inline `on*` event attributes and `javascript:` URIs unfiltered prior to sandbox rendering, and `aiEngine.ts` / `server.ts` referenced deprecated `gemini-3.1-flash-lite` as fallback model. | Medium | Fixed | Hardened `sanitizeGeneratedHtml` to strip inline `on*=` attributes, `javascript:` URIs, `<iframe>`, `<object>`, and `<embed>` alongside `/s/:slug` sandbox CSP, and migrated active fallback model references to `gemini-3.5-flash-lite`. |
| Production External Secrets & Legal Disclosures | `.env.example`, `src/domain/legal.ts` | 1 | Production webhook secrets (`PIX_WEBHOOK_SECRET`, `STRIPE_WEBHOOK_SECRET`), `BACKUP_ENCRYPTION_KEY`, `ADMIN_PASSCODE`, and company CNPJ/DPO legal fields require operator configuration. | Medium | Needs Follow-Up | Declared all required variables in `.env.example`, added explicit pending status checks in `DAX Security Center`, and marked `[PREENCHER / A CONFIRMAR]` placeholders in legal notices. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Session Hydration & Revocation | `src/middleware/auth.ts`, `server.ts` | `requireAuth` and `resolveOptionalUserId` validate HMAC-signed `jti` cookies against active `user_sessions` records and block soft-deleted accounts. |
| Database Access & Parameterization | `src/db/repository.ts` | All PostgreSQL queries use parameterized Drizzle ORM expressions with tenant ownership filters, atomic transactions, and last-admin protection. |
| Secret Management & Encryption | `src/domain/security.ts` | Passwords use bounded `scryptSync` (`<= 128` chars), TOTP secrets and backups use AES-256-GCM, and private credentials remain server-side in `process.env`. |
| Security Monitoring UI | `src/components/AdminPanel.tsx` | `DAX Security Center` surfaces real-time security score, active alerts, pending environment checklists, dependency posture, backups, ANPD deadlines, and filterable audit logs. |

## PoC Verification

### Admin Bootstrap Claim Guard & Cross-Origin Wildcard Rejection

#### Summary
| Field | Value |
|---|---|
| Issue Type | Privilege Escalation & Overly Permissive Cloud Origin Allowlist |
| Impact | High |
| Affected File | `server.ts:1159`, `src/domain/security.ts:244` |
| Test Scenario | Sign in as a non-admin user when an active admin already exists and send `POST /api/admin/claim`; separately send `GET /api/health` with `Origin: https://evil-attacker.run.app`. |

#### How It Was Fixed
`POST /api/admin/claim` checks `countAdminUsers()` and rejects open claims with `403` when at least one admin exists without configured `ADMIN_PASSCODE` / hash, while `isAllowedCorsOrigin` rejects third-party `.run.app` origins not matching `requestHost`, `APP_URL`, or `ALLOWED_ORIGINS`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Non-admin user calls `POST /api/admin/claim` while admin `id=10` exists (`server.ts:1159`) | Fails `countAdminUsers() > 0` check and logs `admin.claim_denied`; returns HTTP `403` |
| 2 | Request with `Origin: https://evil-attacker.run.app` hits CORS middleware (`server.ts:253` -> `src/domain/security.ts:244`) | Hostname mismatch against `requestHost` and `APP_URL`; returns HTTP `403` with no `Access-Control-Allow-Origin` |

#### Conclusion
**Fix Verified** - Non-admin users cannot promote themselves when an admin account exists, and untrusted `.run.app` origins are rejected cleanly.

### Atomic AI Quota Reservation & Password DoS Upper Bound

#### Summary
| Field | Value |
|---|---|
| Issue Type | Usage Quota Race Condition (TOCTOU) & Expensive Hash CPU DoS |
| Impact | High |
| Affected File | `src/db/repository.ts:529`, `server.ts:1278`, `src/domain/security.ts:12` |
| Test Scenario | Trigger AI generation routes via `reserveUserUsage`, and submit a 500-character password to `POST /api/auth/login`. |

#### How It Was Fixed
AI endpoints atomically reserve usage in PostgreSQL before awaiting Gemini (`monthly_usage_count + amount <= limit`) and release quota on model failure; `scryptSync` password helpers reject passwords exceeding `MAX_PASSWORD_LENGTH = 128` up front.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Authenticated AI request calls `reserveUserUsage` (`server.ts:1278` -> `src/db/repository.ts:529`) | Conditional SQL `UPDATE` grants slot atomically or returns `null` (`429` quota reached) |
| 2 | 500-char password hits `POST /api/auth/login` (`server.ts:507`) and `verifyPassword` (`src/domain/security.ts:24`) | Rejected immediately without invoking `scryptSync`; returns HTTP `401` |

#### Conclusion
**Fix Verified** - Concurrent AI requests cannot overshoot monthly limits and overlong passwords cannot stall server CPU.

### Cross-Tenant IDOR, Session Revocation & Vite Dev Server File Isolation

#### Summary
| Field | Value |
|---|---|
| Issue Type | Cross-Tenant Authorization, Logout Session Reuse & Dev Server Source Exposure |
| Impact | High |
| Affected File | `server.ts:1764`, `src/middleware/auth.ts:136`, `vite.config.ts:23` |
| Test Scenario | User B attempts `PATCH`, `DELETE`, `POST /duplicate`, and `GET /versions` on User A's project; User A calls `POST /api/auth/logout` then reuses cookie on `GET /api/auth/me`; client requests `/@fs/.../.env.example` and `/server.ts`. |

#### How It Was Fixed
Project queries and mutations strictly filter by authenticated `userId`, logout revokes the `user_sessions` row checked by `requireAuth`, and Vite `server.fs.deny` blocks sensitive backend and `.env*` files.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | User B sends `PATCH`, `DELETE`, `duplicate`, and `versions` against User A's project ID | Returns `404` / `403` without modifying or reading User A's records |
| 2 | Revoked cookie hits `GET /api/auth/me` after `POST /api/auth/logout` | `validateActiveUserSession` returns inactive; endpoint returns HTTP `401` |
| 3 | Request to `/@fs/.../.env.example` and `/server.ts` hits Vite `server.fs.deny` (`vite.config.ts:23`) | Blocked by Vite with HTTP `403 Restricted` |

#### Conclusion
**Fix Verified** - Cross-tenant isolation, immediate logout revocation, and dev-server file confinement all passed live verification.
