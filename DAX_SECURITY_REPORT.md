# DAX_SECURITY_REPORT — Auditoria de Segurança & Pentest Defensivo (DAXSITES CYBER DEFENSE 30X)

**Escopo Autorizado:** Código-fonte completo do **daxSites** (Frontend React/Vite, Backend Express/Node.js, PostgreSQL/Drizzle ORM, Firebase Auth, Integração Gemini AI, Webhooks Pix e Stripe) e ambiente de desenvolvimento local (`http://localhost:3000`).  
**Data da Auditoria:** 2026-12-07  
**Postura Atual:** Endurecida em código (`DAX Security Center` ativo no Painel Admin), com **pendências exclusivamente de configuração externa** descritas na Seção 5.

---

## 1. Modelo de Ameaças e Superfície de Ataque Mapeada

| Camada | Pontos de Entrada Não Confiáveis | Limite de Confiança & Proteção |
|---|---|---|
| **Rede / Browser** | Headers `Origin`, `Referer`, `Host`, `Cookie`, CORS preflight | `sanitizeHostHeader`, `isAllowedCorsOrigin`, `csrfProtectionMiddleware`, CSP `frame-ancestors`, `X-Content-Type-Options: nosniff` |
| **Autenticação & Sessão** | `POST /api/auth/register`, `/login`, `/firebase`, `/forgot-password`, `/reset-password`, `/api/admin/claim` | `scryptSync` (`N=16384`) limitado a `MAX_PASSWORD_LENGTH=128`, cookie `HttpOnly` com `jti` persistido em `user_sessions`, lockout após 5 falhas, TOTP 2FA opcional |
| **Multi-Tenant & Admin** | `/api/projects/*`, `/api/collections/*`, `/api/generations/*`, `/api/admin/*` | Predicados `userId` em todas as queries/mutações, `requireAdmin`, `writeLimiter`, bloqueio de claim aberto quando já há admin ativo |
| **IA & Consumo (Quotas)** | `/api/ai/process`, `/api/ai/assistant`, `/api/ai/playground`, `/api/ai/demo` | Reserva atômica condicional (`reserveUserUsage` + `releaseUserUsage`), neutralização de delimitadores `"""` contra prompt injection, scanner de dados sensíveis |
| **Pagamentos & Webhooks** | `/api/checkout/pix`, `/api/checkout/stripe`, `/api/webhooks/pix`, `/api/webhooks/stripe` | Rate limiter dedicado (`webhookLimiter`), assinatura HMAC-SHA256 / Stripe temporal, transação atômica com claim condicional (`activateSubscriptionFromPayment`), idempotência em `processed_webhook_events` |
| **Dev Server / Bundler** | Vite dev server em desenvolvimento | `server.fs.strict: true` + `server.fs.deny` bloqueando `.env*`, `*.pem`, `*.key`, `server.ts`, `src/db/**`, `src/lib/firebase-admin.ts` |

---

## 2. Vulnerabilidades Identificadas & Classificadas por Severidade

### Alta (High)
1. **Escalonamento Administrativo Aberto em `/api/admin/claim` (Corrigida)**  
   - **Problema:** Quando existiam administradores cadastrados no banco, mas `ADMIN_PASSCODE` e `admin_passcode_hash` ainda não estavam configurados, o endpoint tratava o cenário como bootstrap aberto e permitia que qualquer usuário autenticado reivindicasse `role = 'admin'`.  
   - **Correção:** `GET /api/admin/bootstrap-status` e `POST /api/admin/claim` agora verificam `countAdminUsers()`. Havendo `>= 1` administrador ativo sem `ADMIN_PASSCODE` / hash configurado, o bootstrap aberto é estritamente bloqueado (`403 Forbidden`) e registrado em `security_audit_logs` (`admin.claim_denied`).
2. **Origens Wildcard Amplas em CORS e CSRF (`*.run.app`, `*.aistudio.google.com`, `localhost` irrestrito) (Corrigida)**  
   - **Problema:** Subdomínios arbitrários em ambientes compartilhados de nuvem (ex.: `https://attacker.run.app` ou `localhost` em outra porta em produção) eram aceitos como origens confiáveis.  
   - **Correção:** Remoção de wildcards amplos; aceitação apenas de mesmo host exato (`requestHost`), `APP_URL`, origens explícitas em `ALLOWED_ORIGINS` e `localhost` exclusivamente quando `!isProduction && isLocalReqHost`.
3. **Condição de Corrida (TOCTOU) na Reserva de Cota de IA e na Ativação de Assinaturas (Corrigida)**  
   - **Problema:** A checagem de limite mensal ocorria antes da chamada ao Gemini e o incremento ocorria apenas depois, permitindo que requisições paralelas ultrapassassem o limite do plano; na ativação de pagamento, webhooks concorrentes podiam tentar aprovar o mesmo pagamento simultaneamente antes do commit.  
   - **Correção:** Reserva atômica prévia no PostgreSQL (`reserveUserUsage` com `WHERE monthly_usage_count + amount <= limit`) com rollback (`releaseUserUsage`) em caso de erro; ativação de pagamento encapsulada em `db.transaction` com atualização condicional `WHERE status <> 'approved'`.

### Média (Medium)
4. **Revogação Ignorada e Conta Deletada em `resolveOptionalUserId` (Corrigida)**  
   - **Problema:** Rotas com usuário opcional não verificavam se o `jti` do cookie já havia sido revogado no banco ou se a conta possuía `deletedAt`.  
   - **Correção:** `resolveOptionalUserId` agora valida `jti`, `validateActiveUserSession` e `!dbUser.deletedAt`.
5. **CPU DoS por Senhas Excessivamente Longas no `scryptSync` (Corrigida)**  
   - **Problema:** Não havia teto máximo de tamanho de senha antes de executar `crypto.scryptSync`.  
   - **Correção:** Limite `MAX_PASSWORD_LENGTH = 128` aplicado com rejeição antecipada em `hashPassword`, `verifyPassword`, `validatePasswordStrength` e rotas de autenticação.
6. **Cabeçalho `Host` Não Sanitizado em Redirecionamentos e URLs de Retorno (Corrigida)**  
   - **Problema:** O cabeçalho `Host` era usado diretamente na construção do redirect HTTPS e das URLs de retorno do Stripe Checkout.  
   - **Correção:** `sanitizeHostHeader` valida estritamente o padrão de hostname/porta e descarta valores contendo CRLF, `@` ou caminhos.
7. **Injeção de Delimitador em Prompts do DAX AI Engine (Mitigada / Endurecida)**  
   - **Problema:** Usuários podiam inserir `"""` no texto para tentar sair do bloco delimitado enviado ao modelo.  
   - **Correção:** `sanitizeUntrustedDelimiters` neutraliza `"""` para `'''` e `PROMPT_INJECTION_GUARD_RULE` orienta explicitamente a ignorar comandos dentro do bloco não confiável.
8. **Exposição Potencial de Arquivos Sensíveis no Vite Dev Server (Corrigida)**  
   - **Problema:** `vite.config.ts` não definia `server.fs.deny` para arquivos de servidor, banco e `.env*`.  
   - **Correção:** `server.fs.strict: true` + bloqueio explícito (`403 Restricted`) para `.env`, `.env.*`, `*.pem`, `*.key`, `.git`, `server.ts`, `src/db/**` e `src/lib/firebase-admin.ts`.
9. **Vazamento de `error.message` Interno em Respostas HTTP 500/502/503 e Rate Limit Ausente em Webhooks/Mutações Admin (Corrigida)**  
   - **Problema:** Alguns blocos `catch` retornavam `error.message` bruto e webhooks/mutações admin não possuíam limitadores específicos.  
   - **Correção:** Padronização de `safePublicError(...)`, `webhookLimiter` nos webhooks Pix/Stripe e `writeLimiter` em todas as mutações `/api/admin/*`.

### Baixa / Informativa & Dependências
10. **Dependências Transitivas e Build CLI (`bun audit`)**  
    - **`@grpc/grpc-js` (`1.9.16`, severidade high/low transitiva via `firebase` / `firebase-admin`):** O aplicativo não expõe servidor gRPC customizado nem utiliza streams gRPC diretos não confiáveis; permanece como dependência transitiva do SDK oficial Firebase e deve ser acompanhada em futuras atualizações maiores dos pacotes `firebase` / `firebase-admin`.  
    - **`esbuild` (`0.25.12` na raiz; `0.18.20` transitivo dentro de `drizzle-kit`):** A versão do projeto está atualizada (`0.25.12`); o `0.18.20` é utilizado apenas em CLI de desenvolvimento (`drizzle-kit`), fora do runtime de produção, e o dev server está protegido por `server.fs.deny` e restrição de origens.  
    - **Argon2id vs `scryptSync`:** O runtime Node `v22.23.5` não expõe `crypto.argon2Sync` nativamente; manteve-se `scryptSync` (`N=16384`, sal de 16 bytes, `MAX_PASSWORD_LENGTH=128`) com comparação em tempo constante (`timingSafeEqual`).

---

## 3. O Que Foi Verificado por Testes

- **Suíte Unitária (`src/domain/domain.test.ts`):** **16/16 testes aprovados**, incluindo validação de rejeição de CORS `.run.app` / `localhost` estrangeiro em produção, rejeição de `Host` injection, teto de DoS `MAX_PASSWORD_LENGTH = 128`, escape de delimitadores contra prompt injection, Pix CRC16, HMAC webhooks, TOTP 2FA e AES-256-GCM.
- **Testes HTTP Defensivos ao Vivo (`http://localhost:3000`):**
  - CORS com `Origin: https://evil-attacker.run.app` bloqueado (`403`, sem `Access-Control-Allow-Origin`).
  - Vite `server.fs.deny` retornando `403 Restricted` para `/@fs/.../.env.example` e `/server.ts`.
  - Rota admin sem sessão (`401`) e com usuário comum (`403`).
  - Tentativa de escalonamento via `POST /api/admin/claim` com usuário comum (`403`).
  - Mutação com cookie sem `Origin`/`X-Requested-With` bloqueada (`403`).
  - Tentativas de IDOR entre Usuário A e Usuário B (`PATCH -> 404`, `DELETE -> 404`, `DUPLICATE -> 404`, `VERSIONS -> 403`).
  - Revogação imediata após `POST /api/auth/logout` (`GET /api/auth/me -> 401`).
  - Senha de 500 caracteres no login rejeitada com `401` em tempo constante/imediato.
  - Webhooks Pix e Stripe com assinatura inválida barrados com `401` e auditados no banco.
- **Inspeção Visual e Console em Navegador (Chromium via `playwright-cli`):**
  - Landing page e **`DAX Security Center`** renderizados em `1440x900` sem erros inesperados no console (apenas o aviso esperado de WebSocket HMR desabilitado do ambiente).

---

## 4. Riscos Residuais & Configurações Externas Pendentes

Nenhum sistema é imune a falhas inéditas ou comprometimento de infraestrutura externa. Para postura operacional completa em produção, ainda dependem de configuração fora do código:
1. Definir `PIX_WEBHOOK_SECRET`, `STRIPE_WEBHOOK_SECRET`, `BACKUP_ENCRYPTION_KEY`, `SESSION_SECRET` forte e `ADMIN_PASSCODE` no provedor de hospedagem.
2. Ativar **2FA (TOTP)** na conta administrativa real (`raul.pvp.gg@gmail.com`) através da aba **Configurações**.
3. Preencher os dados societários/DPO reais (`CNPJ`, razão social, endereço e e-mail do encarregado) onde constam marcadores `[PREENCHER / A CONFIRMAR]` nos documentos legais.
4. Executar periodicamente um snapshot e verificação de restauração no **DAX Security Center** e configurar backups automatizados do Cloud SQL PostgreSQL.
