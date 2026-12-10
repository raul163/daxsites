# daxSites — Plataforma SaaS de Inteligência Artificial

**Slogan:** Transforme suas ideias em resultados extraordinários.

Plataforma SaaS completa para criação, melhoria, análise e gerenciamento de prompts e respostas com o **DAX AI Engine**, equipada com autenticação, banco de dados PostgreSQL, planos configuráveis, integração de pagamentos (Mercado Pago e Stripe) e painel administrativo.

---

## Arquitetura e Estrutura do Projeto

- `server.ts` — Servidor Express (API REST, autenticação, rate limiting, webhooks e integração Vite/produção)
- `src/db/` — Configuração PostgreSQL (`index.ts`), schema Drizzle (`schema.ts`), migração (`drizzle.config.ts`), seed (`seed.ts`) e repositório (`repository.ts`)
- `database/schema.sql` — Referência SQL do schema PostgreSQL
- `src/domain/` — Lógica pura de planos (`plans.ts`), engenharia de prompts (`aiPrompts.ts`), segurança/webhooks (`security.ts`) e testes unitários (`domain.test.ts`)
- `src/services/` — Motor **DAX AI Engine** (`aiEngine.ts`) e gateway de pagamentos **Mercado Pago / Stripe** (`payments.ts`)
- `src/middleware/` — Middleware de autenticação Bearer (HMAC + Firebase Admin) e proteção administrativa (`auth.ts`)
- `src/components/` — Landing Page, Preços, Autenticação, Workspace de IA, Painel do Cliente e Painel Administrativo

---

## 1. Instalação e Execução Local

```bash
npm install
npm run dev
```

Para executar os testes unitários:

```bash
npx --yes tsx --test src/domain/domain.test.ts
```

Para compilar para produção:

```bash
npm run build
npm run start
```

---

## 2. Banco de Dados (PostgreSQL / Cloud SQL)

A aplicação utiliza **PostgreSQL** via Drizzle ORM (`src/db/schema.ts`), com variáveis de conexão injetadas no servidor (`SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`) e usuário administrativo para migrações (`SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD`).

---

## 3. Configuração da Inteligência Artificial (DAX AI Engine)

O DAX AI Engine utiliza a SDK oficial `@google/genai` exclusivamente no backend (`src/services/aiEngine.ts`):

1. Configure `GEMINI_API_KEY` nas variáveis de ambiente / Secrets do servidor.
2. O modelo ativo (`gemini-4-hydrogen` ou `gemini-3.1-flash-lite`) pode ser alternado pelo administrador em **Painel Admin > Ferramentas e Provedor de IA**.

---

## 4. Configuração de Pagamentos (Mercado Pago e Stripe)

As assinaturas recorrentes seguem fluxo seguro: o clique em contratar cria apenas uma cobrança `pending`, e o upgrade de plano ocorre **exclusivamente** após confirmação autenticada via webhook.

### Mercado Pago (Brasil)
- `MERCADOPAGO_ACCESS_TOKEN`: Token de acesso privado da sua conta Mercado Pago.
- `MERCADOPAGO_WEBHOOK_SECRET`: Segredo de assinatura para validar o header `x-signature` no endpoint `POST /api/webhooks/mercadopago`.

### Stripe
- `STRIPE_SECRET_KEY`: Chave secreta da API Stripe.
- `STRIPE_WEBHOOK_SECRET`: Segredo de assinatura para validar `stripe-signature` no endpoint `POST /api/webhooks/stripe`.

> Enquanto `MERCADOPAGO_ACCESS_TOKEN` ou `STRIPE_SECRET_KEY` não estiverem configurados no ambiente, a aba **Meu Plano** disponibiliza o botão **Simular Webhook (Sandbox)** exclusivamente para testes de fluxo sem acesso ao vivo.

---

## 5. Autenticação e Painel Administrativo

- Suporta **Cadastro / Login por e-mail e senha** (hash `scrypt` com salt aleatório e tokens Bearer assinados com HMAC-SHA256) e **Google Sign-In** (Firebase Auth).
- Inclui verificação de e-mail e recuperação de senha.
- Para acesso ao **Painel Admin**:
  - Defina `ADMIN_PASSCODE` nas variáveis de ambiente do servidor, ou utilize o formulário de definição inicial em **Configurações > Acesso Administrativo** após criar sua conta.
