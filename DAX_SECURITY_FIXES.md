# DAX_SECURITY_FIXES — Inventário Técnico das Correções Aplicadas

Este documento detalha as correções e ferramentas defensivas implementadas diretamente no código-fonte do **daxSites**.

---

## 1. Correções Aplicadas por Arquivo

### `server.ts`
- **Escalonamento administrativo (`GET /api/admin/bootstrap-status`, `POST /api/admin/claim`):**
  - Consulta `countAdminUsers()` antes de avaliar claim inicial.
  - Bloqueia estritamente (`403 Forbidden`) qualquer tentativa de reivindicação aberta quando `adminCount > 0` e não existe `ADMIN_PASSCODE` nem `admin_passcode_hash`, registrando evento `admin.claim_denied`.
- **Reserva atômica de cota de IA (`/api/ai/process`, `/api/ai/assistant`, `/api/ai/playground`):**
  - Substitui leitura prévia + incremento posterior por `reserveUserUsage(userId, amount, monthlyLimit)` antes da chamada ao Gemini, revertendo automaticamente via `releaseUserUsage` se a execução falhar.
- **Validação de sessão opcional (`resolveOptionalUserId`):**
  - Valida assinatura, `jti`, registro ativo em `user_sessions` (`validateActiveUserSession`) e ausência de exclusão lógica (`!dbUser.deletedAt`).
- **Sanitização do cabeçalho `Host` e CORS estrito:**
  - Aplica `sanitizeHostHeader` no redirect HTTPS e na origem de retorno do Stripe Checkout.
  - Passa `appUrl: process.env.APP_URL` e `isProduction` para `isAllowedCorsOrigin`.
- **Proteção contra abuso e higiene de erros:**
  - Adiciona `webhookLimiter` às rotas `/api/webhooks/pix` e `/api/webhooks/stripe`.
  - Adiciona `writeLimiter` em todas as rotas mutáveis `/api/admin/*`.
  - Substitui vazamentos de `error.message` em catch `500`/`502`/`503` por `safePublicError(...)`.
  - Remove imports não utilizados (`incrementUserUsage`, `incrementUserUsageBy`, `hasRemainingUsage`).

### `src/domain/security.ts`
- **`MAX_PASSWORD_LENGTH = 128`:** Bloqueia ataque de CPU DoS sobre `scryptSync` tanto em `hashPassword`, `verifyPassword` quanto em `validatePasswordStrength`.
- **`sanitizeHostHeader(hostHeader)`:** Aceita apenas `hostname(:port)` válido (`/^[a-z0-9.-]+(?::\d{1,5})?$/i`), rejeitando CRLF, `@`, barras e espaços.
- **Endurecimento de `isAllowedCorsOrigin` & `validateCsrfRequest`:** Remove wildcards amplos (`.run.app`, `.aistudio.google.com`) e `localhost` irrestrito em produção; libera apenas host exato da requisição, `APP_URL`, lista `ALLOWED_ORIGINS` e `localhost` estritamente em desenvolvimento.

### `src/domain/aiPrompts.ts`
- **`sanitizeUntrustedDelimiters` + `PROMPT_INJECTION_GUARD_RULE`:** Converte `"""` fornecidos pelo usuário em `'''` e instrui `buildAiPromptSpec` e `buildAssistantPromptSpec` a tratar o bloco delimitado exclusivamente como dado não confiável.

### `src/middleware/auth.ts`
- **`csrfProtectionMiddleware`:** Passa `appUrl: process.env.APP_URL` e `isProduction: process.env.NODE_ENV === 'production'` ao validador `validateCsrfRequest`.

### `src/db/repository.ts`
- **`reserveUserUsage` & `releaseUserUsage`:** Atualização atômica condicional (`monthly_usage_count + amount <= limit`) no PostgreSQL para eliminar corridas paralelas na cota de IA.
- **`activateSubscriptionFromPayment`:** Execução integral dentro de `db.transaction` com atualização condicional (`WHERE status <> 'approved'`) impedindo ativação dupla ou corrida de pagamento/cupom.
- **`getAdminSecurityOverview`:** Calcula métricas reais das últimas 24h (`failedLogins24h`, `webhookBlocks24h`, `lockedAccounts`, `unverifiedEmails`), alertas priorizados (`alerts`), checklist de controles (`securityChecks`), score dinâmico (`securityScore`, `postureStatus`), último restore de backup verificado e postura de dependências.

### `vite.config.ts`
- **`server.fs.strict: true` & `server.fs.deny`:** Bloqueia leitura direta via Vite dev server de `.env`, `.env.*`, `*.pem`, `*.key`, `.git`, `server.ts`, `src/db/**` e `src/lib/firebase-admin.ts`.

### `src/types/api.ts` & `src/components/AdminPanel.tsx` (`DAX Security Center`)
- Expande `AdminSecurityOverviewData` e transforma a aba de segurança administrativa no **`DAX Security Center`**, exibindo:
  - Cabeçalho com status de postura (`Saudável` / `Atenção Requerida` / `Crítico`) e **Score de Segurança (`0–100`)**.
  - 8 cartões de telemetria defensiva em tempo real.
  - Painel de **Alertas de Segurança** e **Checklist de Blindagem & Configurações Pendentes**.
  - **Postura de Dependências & Runtime**.
  - Gestão de **Backups Criptografados (AES-256-GCM)**, **Registro de Incidentes (SLA ANPD 3 dias úteis)** e **Trilha de Auditoria** com filtros (`Todos`, `Bloqueios`, `Críticos`).

### `src/domain/domain.test.ts`
- Adiciona suíte cobrindo CORS contra `.run.app`/`localhost` forjado, `sanitizeHostHeader`, teto de senha (`MAX_PASSWORD_LENGTH = 128`) e neutralização contra prompt injection (`16/16` testes aprovados).
