# AUDITORIA DE SEGURANÇA, PROTEÇÃO DE DADOS E CONFORMIDADE JURÍDICA — DAXSITES 20X

**Plataforma:** daxSites (React 19 + TypeScript + Vite + Express + PostgreSQL/Cloud SQL + Drizzle ORM + Firebase Auth + Google Gemini + Pix + Stripe)  
**Data da Auditoria e Implementação:** 06/12/2026  
**Objetivo:** Diagnóstico técnico e jurídico-digital completo com remediação direta no código-fonte, sem quebra das funcionalidades existentes (incluindo login persistente seguro).

---

## 1. Resumo Executivo e Metodologia

Foi realizada uma análise integral da superfície de ataque do **daxSites** cobrindo:
- Camada de cliente (`src/context/AuthContext.tsx`, `LandingPage.tsx`, `AiWorkspace.tsx`, `AuthView.tsx`, `BillingView.tsx`, `SettingsView.tsx`, `AdminPanel.tsx`, `utils/funnel.ts`);
- Camada de domínio (`src/domain/security.ts`, `src/domain/compliance.ts`);
- Middleware e servidor HTTP (`server.ts`, `src/middleware/auth.ts`, `src/services/payments.ts`, `src/services/aiEngine.ts`);
- Camada de persistência (`src/db/schema.ts`, `src/db/repository.ts`, PostgreSQL/Cloud SQL).

Todas as vulnerabilidades de risco **Crítico**, **Alto** e **Médio** identificadas em código foram remediadas e verificadas por testes unitários, validação de compilação/lint, testes PoC ao vivo contra `http://localhost:3000` e inspeção em navegador headless Chromium.

---

## 2. Matriz de Achados e Correções Implementadas

| Severidade | Área | Achado Original | Correção Implementada no Código | Status |
|---|---|---|---|---|
| **Crítico** | Sessões & Tokens | Token JWT de sessão era armazenado em `localStorage` (`daxsites_token`), exposto a XSS, e não possuía revogação no servidor em caso de logout ou troca de senha. | Migração integral para cookie `HttpOnly` (`daxsites_session`, `SameSite=Lax` local / `SameSite=None; Secure; Partitioned` em HTTPS) vinculado a `user_sessions` (SHA-256 do `jti`) com revogação real no logout, revogação individual/global de dispositivos e purga automática do `localStorage` legado. | **Corrigido** |
| **Crítico** | Acesso Privilegiado | Existência de fallback de e-mail administrativo pessoal no repositório de usuários e ausência de proteção explícita contra remoção do último administrador. | Remoção do fallback pessoal, fluxo seguro de claim apenas quando não existe administrador ativo, e trava no repositório impedindo rebaixamento/exclusão do último usuário `admin`. | **Corrigido** |
| **Crítico** | Webhooks & Anti-Fraude | Ausência de registro idempotente para replay de webhooks Pix/Stripe, tolerância frouxa de centavos em divergência de valor e resgate não atômico de cupom sob concorrência. | Criação da tabela `processed_webhook_events` com guarda de idempotência anti-replay, verificação de valor estrita (`> 1` centavo) e resgate atômico de cupom (`used_count < max_uses`) em transação. | **Corrigido** |
| **Alto** | Controle de Acesso (IDOR) | Ao criar ou editar projetos com `collectionId`, o servidor não validava a propriedade da coleção pelo usuário autenticado. | Verificação obrigatória em `createUserProject` e `updateUserProject` garantindo que `collectionId` pertence ao `userId` autenticado (`403 Forbidden` em tentativas cruzadas). | **Corrigido** |
| **Alto** | Proteção de Conta & Força Bruta | Ausência de bloqueio progressivo por conta após múltiplas tentativas de senha inválidas e ausência de segundo fator (2FA). | Bloqueio automático após 5 tentativas falhas (15 minutos, `429`) com registro em auditoria + implementação completa de **2FA TOTP (RFC 6238)** em `node:crypto` com segredo cifrado em AES-256-GCM e QR Code no painel do usuário. | **Corrigido** |
| **Alto** | CSRF & CORS | API aceitava chamadas sem verificação estrita de origem/CSRF para cookies e permitia origens excessivamente amplas. | Lista branca estrita de CORS (`isAllowedCorsOrigin` + `ALLOWED_ORIGINS`) e `csrfProtectionMiddleware` bloqueando mutações com cookie sem `Origin`/`Referer` confiável ou cabeçalho `X-Requested-With`. | **Corrigido** |
| **Alto** | Headers & Expiração de Token | Ausência de Content-Security-Policy (CSP), HSTS em produção e expiração curta em tokens de verificação de e-mail. | Cabeçalhos CSP, `X-Frame-Options`, `X-Content-Type-Options`, HSTS e redirecionamento HTTPS em produção + expiração explícita de 24h (`verification_expires_at`) para validação de e-mail. | **Corrigido** |
| **Alto** | Backup & Continuidade | Ausência de mecanismo nativo de snapshot cifrado e verificação de integridade dos dados críticos. | Endpoints administrativos `/api/admin/backups/export` e `/api/admin/backups/:id/verify` gerando snapshots cifrados em **AES-256-GCM** com hash SHA-256 e verificação de integridade sem perda de dados. | **Corrigido** |
| **Médio** | Privacidade, IA & LGPD (Art. 18) | Falta de central de privacidade, inventário de dados, exportação pelo titular, exclusão/anonimização definitiva e aviso preventivo contra envio de dados sensíveis em prompts. | Detector cliente (`scanSensitivePromptContent`) de CPF, CNPJ, cartões (Luhn), chaves de API, JWTs e chaves PEM com mascaramento em 1 clique; banner granular de cookies (analytics desmarcado por padrão); Central LGPD em Configurações (consentimento, inventário, exportação JSON e exclusão/anonimização confirmada por senha). | **Corrigido** |
| **Médio** | Conformidade CDC & Decreto nº 7.962/2013 | Ausência de resumo contratual pré-checkout explícito (direito de arrependimento em 7 dias) e documentos legais acessíveis. | Resumo pré-contratação no `BillingView` + Modal de 6 documentos jurídicos em português (`Privacidade`, `Termos`, `Cookies`, `Pagamentos e CDC`, `Uso Aceitável`, `Identificação do Fornecedor`) com marcadores `[PREENCHER / A CONFIRMAR]`. | **Corrigido** |
| **Baixo** | Dependências Transientes | `bun audit` apontou vulnerabilidades transientes em `@grpc/grpc-js` (dentro de `firebase`/`firebase-admin`) e `esbuild` (dev tooling `vite`/`drizzle-kit`/`tsx`). | Documentado para monitoramento e atualização controlada de toolchain sem alterar contratos externos no runtime atual. | **Monitorado** |

---

## 3. Governança de Incidentes, LGPD e Plano de Backup/Restore

### 3.1. Registro de Incidentes e Prazo ANPD (3 Dias Úteis)
- A tabela `security_incidents` e a função `calculateAnpdDeadline` calculam automaticamente o prazo legal de comunicação à ANPD (3 dias úteis, conforme Resolução CD/ANPD nº 15/2024).
- O painel administrativo (`Painel Admin -> Segurança & LGPD`) centraliza abertura, triagem, contenção, registro de notificação aos titulares/ANPD e encerramento de incidentes, acompanhados por logs de auditoria com anonimização automática de IP (`anonymizeIpForLog`).

### 3.2. Runbook de Backup Cifrado e Restauração
1. **Geração sob demanda (ou rotina agendada):** O administrador autenticado (idealmente com 2FA ativo) gera o pacote em `Segurança & LGPD -> Gerar Backup Cifrado (AES-256-GCM)`.
2. **Armazenamento seguro:** Baixar o JSON cifrado e manter cópia offline / storage segregado com `BACKUP_ENCRYPTION_KEY` armazenada em cofre de segredos separado do banco.
3. **Teste periódico de integridade:** Acionar `Verificar restauração` no painel administrativo para validar decifragem AES-256-GCM, hash SHA-256 e contagem estrutural de tabelas (`users`, `projects`, `subscriptions`, `payments`).

---

## 4. Pendências Externas e Jurídicas Obrigatórias (`[PREENCHER / A CONFIRMAR]`)

Nenhuma informação societária ou fiscal foi inventada no código. Antes da operação comercial pública em escala, o responsável legal deve preencher os dados reais no componente `src/domain/compliance.ts` / painel de configurações públicas e validar com assessoria jurídica:
1. **Identificação do Fornecedor (Decreto nº 7.962/2013):**
   - Razão Social ou Nome Empresarial completo `[PREENCHER / A CONFIRMAR]`;
   - CNPJ ou CPF do responsável legal `[PREENCHER / A CONFIRMAR]`;
   - Endereço físico/sede completo para notificações e citações `[PREENCHER / A CONFIRMAR]`.
2. **Encarregado pelo Tratamento de Dados Pessoais — DPO (Art. 41 da LGPD):**
   - Nome do DPO e canal de e-mail dedicado (ex.: `privacidade@seudominio.com.br`) `[PREENCHER / A CONFIRMAR]`.
3. **Variáveis de Ambiente de Produção (`.env` / Secrets Manager):**
   - `AUTH_SESSION_SECRET`, `BACKUP_ENCRYPTION_KEY`, `ALLOWED_ORIGINS`, `STRIPE_WEBHOOK_SECRET`, `PIX_WEBHOOK_SECRET` e credenciais `SMTP_*` para entrega transacional de e-mails de verificação e recuperação de senha.

> **Aviso de Transparência:** Esta auditoria técnica implementa salvaguardas de engenharia e controles aderentes à LGPD, ao CDC e ao Decreto nº 7.962/2013 no software, mas **não substitui** parecer jurídico formal ou auditoria independente de certificação (ISO/IEC 27001 / SOC 2).
