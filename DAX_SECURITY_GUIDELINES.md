# DAX_SECURITY_GUIDELINES — Diretrizes Contínuas de Segurança e Operação

Guia prático para manutenção segura do **daxSites** em desenvolvimento e produção.

---

## 1. Segredos & Variáveis de Ambiente

Nunca comite segredos no repositório nem exponha chaves privadas no bundle Vite (`VITE_*`). Em produção, configure obrigatoriamente no painel de segredos do servidor:

- `SESSION_SECRET`: mínimo 32 caracteres aleatórios criptográficos (`openssl rand -hex 32`).
- `ADMIN_PASSCODE`: senha forte dedicada caso utilize rotação/reivindicação de acesso admin.
- `PIX_WEBHOOK_SECRET`: segredo HMAC-SHA256 compartilhado com o provedor Pix.
- `STRIPE_WEBHOOK_SECRET`: segredo `whsec_...` oficial do endpoint Stripe.
- `BACKUP_ENCRYPTION_KEY`: chave exclusiva de 32+ caracteres para cifrar backups AES-256-GCM (nunca reutilize `SESSION_SECRET`).
- `APP_URL` e `ALLOWED_ORIGINS`: URLs canônicas HTTPS da aplicação (ex.: `https://daxsites.com.br`).

---

## 2. Política de Acesso Administrativo & Sessões

1. **2FA Obrigatório para Administradores:** Toda conta com `role = 'admin'` deve ativar autenticação em duas etapas (TOTP) em **Configurações**. O **DAX Security Center** alerta sempre que `mfaProtectedAdmins < totalAdmins`.
2. **Princípio do Menor Privilégio:** Conceda `admin` apenas pelo painel administrativo autenticado ou diretamente no banco em caso de recuperação emergencial; nunca crie rotas de auto-promoção abertas.
3. **Revogação Imediata:** Em suspeita de comprometimento de dispositivo, encerre todas as sessões na aba **Configurações → Privacidade & Sessões Ativas** (revoga `user_sessions` instantaneamente).

---

## 3. Regras de Desenvolvimento Seguro (Código Novo)

- **Queries PostgreSQL:** Utilize sempre Drizzle ORM parametrizado com filtro explícito de propriedade (`eq(table.userId, authUserId)`). Nunca concatene input de usuário em SQL bruto.
- **Novas Rotas Mutáveis:** Proteja com `requireAuth` (ou `requireAdmin`), `writeLimiter` (ou `authLimiter`), validação estrita de tipo/tamanho e `csrfProtectionMiddleware` (herdado em `/api/*`).
- **Tratamento de Erros:** Capture exceções e retorne `safePublicError(error, 'Mensagem genérica em PT-BR.')` para evitar vazamento de stack traces, nomes de tabelas ou segredos.
- **Prompts de IA:** Passe textos de usuários por `sanitizeUntrustedDelimiters` e mantenha `PROMPT_INJECTION_GUARD_RULE` em `systemInstruction`. Nunca execute saídas da IA diretamente como HTML bruto ou comandos de sistema.

---

## 4. Rotina de Backups, Dependências & Incidentes (LGPD / ANPD)

1. **Backups Criptografados:** Exporte snapshots semanais pelo **DAX Security Center** e clique em **"Verificar restauração"** para testar integridade SHA-256 e descriptografia AES-256-GCM. Mantenha também snapshots automatizados no Cloud SQL.
2. **Incidentes de Segurança (Resolução ANPD nº 15/2024):** Registre imediatamente qualquer evento relevante no formulário de incidentes do **DAX Security Center**; o sistema calcula o prazo legal de **3 dias úteis** para comunicação à ANPD e aos titulares.
3. **Auditoria de Pacotes:** Rode `bun audit` regularmente após atualizar pacotes (`package.json`). Acompanhe atualizações principais dos SDKs `firebase` e `firebase-admin` para absorver correções transitivas de `@grpc/grpc-js`.
