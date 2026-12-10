export type SensitiveDataType =
  | 'cpf'
  | 'cnpj'
  | 'credit_card'
  | 'api_key'
  | 'private_key'
  | 'jwt'
  | 'password_inline';

export interface SensitiveFinding {
  type: SensitiveDataType;
  label: string;
  sample: string;
  severity: 'high' | 'medium';
}

export interface PromptSensitivityResult {
  hasSensitiveData: boolean;
  findings: SensitiveFinding[];
  maskedText: string;
}

export type LegalDocumentId =
  | 'privacidade'
  | 'termos'
  | 'cookies'
  | 'pagamentos'
  | 'uso_aceitavel'
  | 'fornecedor';

export interface LegalSection {
  heading: string;
  body: string[];
}

export interface LegalDocumentDefinition {
  id: LegalDocumentId;
  title: string;
  shortTitle: string;
  legalBasis: string;
  updatedAt: string;
  sections: LegalSection[];
}

export interface LgpdDataCategory {
  category: string;
  examples: string;
  purpose: string;
  legalBasis: string;
  retention: string;
  sharing: string;
}

export interface CookieConsentPreference {
  essential: true;
  analytics: boolean;
  updatedAt: string;
  version: string;
}

export const COOKIE_CONSENT_STORAGE_KEY = 'daxsites_cookie_consent_v1';
export const COOKIE_CONSENT_VERSION = '2026-12';

export const ALLOWLISTED_TOOL_KEYS = [
  'prompt_enhancer',
  'response_enhancer',
  'prompt_master',
  'prompt_analyzer',
] as const;

export function isValidCpfDigits(rawCpf: string): boolean {
  const digits = rawCpf.replace(/\D/g, '');
  if (digits.length !== 11 || /^(\d)\1{10}$/.test(digits)) return false;

  let sum = 0;
  for (let i = 0; i < 9; i += 1) {
    sum += Number(digits[i]) * (10 - i);
  }
  let check1 = (sum * 10) % 11;
  if (check1 === 10) check1 = 0;
  if (check1 !== Number(digits[9])) return false;

  sum = 0;
  for (let i = 0; i < 10; i += 1) {
    sum += Number(digits[i]) * (11 - i);
  }
  let check2 = (sum * 10) % 11;
  if (check2 === 10) check2 = 0;
  return check2 === Number(digits[10]);
}

export function isValidCnpjDigits(rawCnpj: string): boolean {
  const digits = rawCnpj.replace(/\D/g, '');
  if (digits.length !== 14 || /^(\d)\1{13}$/.test(digits)) return false;

  const calc = (sliceLen: number, weights: number[]) => {
    let sum = 0;
    for (let i = 0; i < sliceLen; i += 1) {
      sum += Number(digits[i]) * weights[i];
    }
    const mod = sum % 11;
    return mod < 2 ? 0 : 11 - mod;
  };

  const w1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const w2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  return calc(12, w1) === Number(digits[12]) && calc(13, w2) === Number(digits[13]);
}

export function isValidLuhnCard(rawCard: string): boolean {
  const digits = rawCard.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let digit = Number(digits[i]);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

function maskPreview(value: string): string {
  if (value.length <= 8) return '***';
  return `${value.slice(0, 4)}...${value.slice(-3)}`;
}

export function scanSensitivePromptContent(text: string): PromptSensitivityResult {
  if (!text || !text.trim()) {
    return { hasSensitiveData: false, findings: [], maskedText: text };
  }

  const findings: SensitiveFinding[] = [];
  let maskedText = text;
  const seen = new Set<string>();

  const pushFinding = (finding: SensitiveFinding, matchText: string, placeholder: string) => {
    const key = `${finding.type}:${matchText}`;
    if (!seen.has(key)) {
      seen.add(key);
      findings.push(finding);
    }
    maskedText = maskedText.split(matchText).join(placeholder);
  };

  const cpfMatches = text.match(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g) || [];
  for (const match of cpfMatches) {
    if (isValidCpfDigits(match)) {
      pushFinding(
        { type: 'cpf', label: 'CPF detectado', sample: maskPreview(match), severity: 'high' },
        match,
        '[CPF_PROTEGIDO]'
      );
    }
  }

  const cnpjMatches = text.match(/\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g) || [];
  for (const match of cnpjMatches) {
    if (isValidCnpjDigits(match)) {
      pushFinding(
        { type: 'cnpj', label: 'CNPJ detectado', sample: maskPreview(match), severity: 'medium' },
        match,
        '[CNPJ_PROTEGIDO]'
      );
    }
  }

  const cardMatches = text.match(/\b(?:\d[ -]*?){13,19}\b/g) || [];
  for (const match of cardMatches) {
    const digitsOnly = match.replace(/\D/g, '');
    if (digitsOnly.length >= 13 && digitsOnly.length <= 19 && isValidLuhnCard(digitsOnly)) {
      pushFinding(
        {
          type: 'credit_card',
          label: 'Possível número de cartão',
          sample: maskPreview(digitsOnly),
          severity: 'high',
        },
        match,
        '[CARTAO_PROTEGIDO]'
      );
    }
  }

  const apiKeyRegex =
    /\b(?:AIza[0-9A-Za-z_-]{30,}|sk-(?:live|test|proj)?-?[0-9A-Za-z_-]{16,}|ghp_[0-9A-Za-z]{20,}|github_pat_[0-9A-Za-z_]{20,})\b/g;
  for (const match of text.match(apiKeyRegex) || []) {
    pushFinding(
      {
        type: 'api_key',
        label: 'Chave de API / Token secreto',
        sample: maskPreview(match),
        severity: 'high',
      },
      match,
      '[CHAVE_API_REMOVIDA]'
    );
  }

  const privateKeyRegex = /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g;
  for (const match of text.match(privateKeyRegex) || []) {
    pushFinding(
      {
        type: 'private_key',
        label: 'Chave privada criptográfica',
        sample: '-----BEGIN PRIVATE KEY-----',
        severity: 'high',
      },
      match,
      '[CHAVE_PRIVADA_REMOVIDA]'
    );
  }

  const jwtRegex = /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g;
  for (const match of text.match(jwtRegex) || []) {
    pushFinding(
      { type: 'jwt', label: 'Token JWT detectado', sample: maskPreview(match), severity: 'high' },
      match,
      '[TOKEN_JWT_REMOVIDO]'
    );
  }

  const inlineSecretRegex =
    /(?:senha|password|passwd|secret|token_privado|api_key)\s*[:=]\s*["']?([^\s"']{4,})["']?/gi;
  let secretMatch: RegExpExecArray | null;
  while ((secretMatch = inlineSecretRegex.exec(text)) !== null) {
    const full = secretMatch[0];
    const secretVal = secretMatch[1];
    if (secretVal && !secretVal.startsWith('[') && !secretVal.startsWith('{{')) {
      pushFinding(
        {
          type: 'password_inline',
          label: 'Credencial ou senha explícita',
          sample: '***',
          severity: 'high',
        },
        secretVal,
        '[CREDENCIAL_REMOVIDA]'
      );
      if (full === secretVal) break;
    }
  }

  return {
    hasSensitiveData: findings.length > 0,
    findings,
    maskedText,
  };
}

export function calculateAnpdDeadline(detectedAt: Date | string, businessDays = 3): Date {
  const start = typeof detectedAt === 'string' ? new Date(detectedAt) : new Date(detectedAt.getTime());
  if (Number.isNaN(start.getTime())) {
    return calculateAnpdDeadline(new Date(), businessDays);
  }
  const cursor = new Date(start.getTime());
  let remaining = Math.max(1, Math.floor(businessDays));
  while (remaining > 0) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    const day = cursor.getUTCDay();
    if (day !== 0 && day !== 6) {
      remaining -= 1;
    }
  }
  return cursor;
}

export const LGPD_DATA_INVENTORY: LgpdDataCategory[] = [
  {
    category: 'Identificação e Acesso',
    examples: 'Nome, e-mail, papel de acesso, status de verificação, sessões ativas (user-agent e prefixo de IP)',
    purpose: 'Autenticação persistente revogável, prevenção a invasões e atendimento de suporte.',
    legalBasis: 'Execução de contrato (Art. 7º, V) e prevenção à fraude/segurança (Art. 7º, IX / Art. 11).',
    retention: 'Enquanto a conta estiver ativa; sessões revogadas ou expiradas por até 90 dias para auditoria.',
    sharing: 'Infraestrutura Cloud SQL (PostgreSQL) e Firebase Auth quando login social for utilizado.',
  },
  {
    category: 'Prompts, Projetos e Histórico de IA',
    examples: 'Textos enviados às ferramentas, resultados gerados, coleções, notas e versões salvas',
    purpose: 'Prestação do serviço de engenharia de prompts, histórico e versionamento do usuário.',
    legalBasis: 'Execução de contrato (Art. 7º, V) mediante solicitação do titular.',
    retention: 'Starter: 30 dias | PRO: 180 dias | Studio: ilimitado (ou até exclusão pelo usuário).',
    sharing: 'Google Gemini API exclusivamente para inferência em tempo real da solicitação enviada.',
  },
  {
    category: 'Assinaturas, Pagamentos e Cupons',
    examples: 'Plano contratado, ciclo, status de pagamento, valor em centavos, identificador de transação Pix/Stripe',
    purpose: 'Liberação de plano, validação antifraude de webhooks e cumprimento de obrigações fiscais.',
    legalBasis: 'Execução de contrato (Art. 7º, V) e cumprimento de obrigação legal/regulatória (Art. 7º, II).',
    retention: 'Registros fiscais/financeiros mantidos por no mínimo 5 anos com anonimização de conta quando solicitada.',
    sharing: 'Provedores de pagamento configurados (Pix / Stripe).',
  },
  {
    category: 'Preferências de Cookies e Telemetria',
    examples: 'Consentimento de cookies essenciais/analíticos e eventos agregados de funil quando autorizado',
    purpose: 'Manter sessão segura e, somente com consentimento, medir conversão dos recursos da plataforma.',
    legalBasis: 'Legítimo interesse estrito para cookies essenciais de sessão e Consentimento (Art. 7º, I) para analíticos.',
    retention: 'Até revogação pelo titular ou 12 meses.',
    sharing: 'Armazenamento interno sem venda de dados a terceiros.',
  },
];

export const LEGAL_DOCUMENTS: LegalDocumentDefinition[] = [
  {
    id: 'privacidade',
    title: 'Política de Privacidade e Proteção de Dados (LGPD)',
    shortTitle: 'Privacidade',
    legalBasis: 'Lei nº 13.709/2018 (LGPD) e Lei nº 12.965/2014 (Marco Civil da Internet)',
    updatedAt: '06/12/2026',
    sections: [
      {
        heading: '1. Controlador e Escopo',
        body: [
          'Esta Política descreve como a plataforma daxSites coleta, utiliza, armazena e protege dados pessoais em conformidade com a Lei Geral de Proteção de Dados (Lei nº 13.709/2018).',
          'Dados societários formais do controlador e nome completo do Encarregado (DPO) constam na aba "Identificação do Fornecedor" com marcadores de validação jurídica pré-lançamento.',
        ],
      },
      {
        heading: '2. Dados Coletados e Bases Legais',
        body: [
          'Coletamos apenas o estritamente necessário: dados cadastrais (nome, e-mail, hash seguro de senha ou vínculo Google/Firebase), registros de sessões ativas para segurança e prevenção a acessos indevidos, histórico de prompts conforme retenção do plano e registros de assinatura/pagamento.',
          'Não coletamos dados sensíveis intencionalmente. Recomendamos não inserir CPF, senhas, chaves privadas ou segredos corporativos dentro de prompts.',
        ],
      },
      {
        heading: '3. Uso de Inteligência Artificial (Google Gemini)',
        body: [
          'Os textos inseridos no Workspace ou no Demo são enviados via servidor seguro ao provedor Google Gemini estritamente para gerar a melhoria ou análise solicitada. O daxSites realiza verificação preventiva client-side para alertar quando detecta possíveis CPFs, cartões ou chaves de API antes do envio.',
        ],
      },
      {
        heading: '4. Direitos do Titular (Art. 18 da LGPD)',
        body: [
          'Você pode exercer diretamente nas Configurações da sua conta: (i) confirmação e acesso com exportação portável em JSON; (ii) atualização de nome; (iii) revogação de consentimento analítico e encerramento de sessões; (iv) exclusão e anonimização da conta, preservando somente registros legais/fiscais obrigatórios de forma anonimizada.',
        ],
      },
      {
        heading: '5. Segurança e Incidentes (Resolução CD/ANPD nº 15/2024)',
        body: [
          'Utilizamos cookies HttpOnly assinados e revogáveis no banco de dados, verificação HMAC em webhooks, criptografia em repouso/trânsito e trilha de auditoria administrativa. Em caso de incidente relevante envolvendo dados pessoais, o controlador avalia e comunica à ANPD e aos titulares afetados no prazo legal de 3 dias úteis a partir do conhecimento do fato.',
        ],
      },
    ],
  },
  {
    id: 'termos',
    title: 'Termos de Uso da Plataforma daxSites',
    shortTitle: 'Termos de Uso',
    legalBasis: 'Código Civil Brasileiro, CDC (Lei nº 8.078/1990) e Marco Civil da Internet',
    updatedAt: '06/12/2026',
    sections: [
      {
        heading: '1. Objeto e Planos de Acesso',
        body: [
          'O daxSites oferece ferramentas SaaS de engenharia de prompts, melhoria de respostas e análise técnica via DAX AI Engine, disponibilizadas nos planos Starter (gratuito com até 25 execuções/mês), PRO (250 execuções/mês e ferramentas completas) e Studio (execuções ilimitadas dentro de política de uso justo).',
        ],
      },
      {
        heading: '2. Conta, Segurança e Responsabilidade',
        body: [
          'O acesso é pessoal e intransferível. O usuário deve manter senha forte e, quando disponível (especialmente contas administrativas), habilitar autenticação em dois fatores (2FA).',
          'É possível encerrar todas as sessões ativas a qualquer momento nas Configurações em caso de suspeita de acesso indevido.',
        ],
      },
      {
        heading: '3. Propriedade Intelectual e Conteúdos Gerados',
        body: [
          'Os prompts originais inseridos pelo usuário e os projetos salvos pertencem ao próprio usuário. A marca daxSites, interface, bibliotecas nativas e arquitetura do sistema pertencem ao controlador.',
          'Resultados gerados por modelos de IA possuem natureza probabilística e devem ser revisados pelo usuário antes de aplicação jurídica, médica, financeira ou crítica.',
        ],
      },
      {
        heading: '4. Suspensão e Alterações',
        body: [
          'Contas que violem a Política de Uso Aceitável, realizem abuso automatizado ou tentem burlar limites de cota/pagamento poderão ser suspensas mediante registro auditado.',
        ],
      },
    ],
  },
  {
    id: 'cookies',
    title: 'Política de Cookies, Sessão Persistente e Telemetria',
    shortTitle: 'Cookies',
    legalBasis: 'LGPD (Art. 7º e Art. 8º) e boas práticas da ANPD',
    updatedAt: '06/12/2026',
    sections: [
      {
        heading: '1. Cookies Estritamente Necessários (Sempre Ativos)',
        body: [
          'Utilizamos cookie de sessão seguro (HttpOnly, SameSite=None, Partitioned) para manter sua conta conectada mesmo após recarregar ou fechar o navegador, até que você clique em "Sair" ou revogue a sessão.',
          'Sem esse cookie essencial, a autenticação segura e a proteção contra falsificação de requisições (CSRF) não operam corretamente.',
        ],
      },
      {
        heading: '2. Telemetria e Medição de Produto (Opcional / Opt-In)',
        body: [
          'Eventos não essenciais de funil (visualização de seções, cliques em calculadora PRO ou métricas agregadas de navegação) somente são enviados quando o usuário autoriza expressamente no banner de cookies ou nas Configurações de Privacidade.',
          'Você pode alterar ou revogar sua preferência a qualquer instante sem perda de acesso às suas ferramentas.',
        ],
      },
    ],
  },
  {
    id: 'pagamentos',
    title: 'Política de Pagamentos, Renovação e Cancelamentos',
    shortTitle: 'Pagamentos e CDC',
    legalBasis: 'Código de Defesa do Consumidor (Lei nº 8.078/1990) e Decreto nº 7.962/2013',
    updatedAt: '06/12/2026',
    sections: [
      {
        heading: '1. Transparência Pré-Contratação',
        body: [
          'Antes de gerar o código Pix ou redirecionar ao Stripe, exibimos integralmente: plano escolhido, periodicidade (mensal ou anual), valor total em Reais (BRL), eventuais cupons aplicados e condições de renovação ou término de ciclo.',
        ],
      },
      {
        heading: '2. Confirmação e Segurança Financeira',
        body: [
          'Pagamentos Pix e Stripe somente liberam planos após validação de assinatura criptográfica e correspondência exata do valor e do pedido no servidor, prevenindo adulterações de cliente ou uso duplicado de webhooks.',
        ],
      },
      {
        heading: '3. Cancelamento e Direito de Arrependimento (Art. 49 do CDC)',
        body: [
          'O usuário pode cancelar a renovação da assinatura diretamente no painel de Cobrança sem multas ocultas, mantendo o acesso até o fim do ciclo já quitado.',
          'Nos termos do Art. 49 do Código de Defesa do Consumidor, o titular tem o direito de solicitar o cancelamento e reembolso integral em até 7 (sete) dias corridos a contar da contratação inicial pelos canais de suporte ou painel.',
        ],
      },
    ],
  },
  {
    id: 'uso_aceitavel',
    title: 'Política de Uso Aceitável e Segurança de IA',
    shortTitle: 'Uso Aceitável',
    legalBasis: 'Segurança Cibernética, Propriedade Intelectual e Prevenção a Abusos',
    updatedAt: '06/12/2026',
    sections: [
      {
        heading: '1. Condutas Proibidas',
        body: [
          'É proibido utilizar o DAX AI Engine para gerar malware, campanhas de phishing, exploração de vulnerabilidades sem autorização, spam em massa, conteúdo ilícito ou engenharia reversa de limites e cobranças da plataforma.',
        ],
      },
      {
        heading: '2. Higiene de Dados em Prompts',
        body: [
          'Recomendamos substituir dados pessoais reais (CPF, senhas, segredos de produção, dados bancários) por variáveis genéricas como [NOME_CLIENTE] ou [CHAVE_EXEMPLO]. Nossa interface oferece alerta e mascaramento rápido antes do envio.',
        ],
      },
    ],
  },
  {
    id: 'fornecedor',
    title: 'Identificação do Fornecedor e Canal de Privacidade (Decreto nº 7.962/2013)',
    shortTitle: 'Fornecedor',
    legalBasis: 'Decreto Federal nº 7.962/2013 (Comércio Eletrônico) e Art. 41 da LGPD',
    updatedAt: '06/12/2026',
    sections: [
      {
        heading: '1. Dados Societários e Cadastrais',
        body: [
          'Nome Fantasia: daxSites (Plataforma SaaS de Engenharia de Prompts)',
          'Razão Social / Titular Legal: [PREENCHER / A CONFIRMAR COM JURÍDICO ANTES DE PRODUÇÃO COMERCIAL]',
          'CNPJ ou CPF Responsável: [PREENCHER / A CONFIRMAR — NUNCA INVENTAR DOCUMENTO FISCAL]',
          'Endereço Físico / Sede para Citações e Comunicações: [PREENCHER ENDEREÇO COMPLETO / A CONFIRMAR]',
        ],
      },
      {
        heading: '2. Atendimento ao Consumidor e Encarregado de Dados (DPO)',
        body: [
          'Canal de Suporte e Arrependimento (CDC): Utilize o formulário de Suporte autenticado na plataforma ou o e-mail de suporte exibido nas configurações públicas do site.',
          'Encarregado pelo Tratamento de Dados Pessoais (DPO — Art. 41 LGPD): [PREENCHER NOME DO ENCARREGADO E E-MAIL DEDICADO, ex.: privacidade@seudominio.com.br]',
          'Nota de Transparência: Campos marcados com [PREENCHER / A CONFIRMAR] exigem preenchimento formal pelo responsável legal antes da operação comercial definitiva.',
        ],
      },
    ],
  },
];

export function sanitizeCookiePreference(raw: unknown): CookieConsentPreference | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<CookieConsentPreference>;
  if (typeof obj.analytics !== 'boolean') return null;
  return {
    essential: true,
    analytics: obj.analytics,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : new Date().toISOString(),
    version: typeof obj.version === 'string' ? obj.version : COOKIE_CONSENT_VERSION,
  };
}
