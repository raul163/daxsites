import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  AiPromptContext,
  AnalyzerResult,
  DaxAssistantResult,
  buildAiPromptSpec,
  buildAssistantPromptSpec,
  formatAnalyzerMarkdown,
  parseAnalyzerResponse,
  parseAssistantResponse,
} from '../domain/aiPrompts.ts';
import {
  CreatorSiteFile,
  ParsedCreatorSiteResult,
  buildCreatorSiteEditPrompt,
  buildCreatorSiteGenerationPrompt,
  parseCreatorSiteAiResponse,
} from '../domain/creatorSites.ts';
import { DetailLevel, ToolId } from '../domain/plans.ts';
import { getSetting, logSystemError } from '../db/repository.ts';

const ALLOWED_TEXT_MODELS = new Set([
  'gemini-4-hydrogen',
  'gemini-3.5-flash-lite',
]);

const DEFAULT_AI_TIMEOUT_MS = 28000;
const CREATOR_SITE_TIMEOUT_MS = 52000;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY não configurada no servidor. Configure a chave em Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function resolveActiveAiModel(): Promise<string> {
  try {
    const configured = await getSetting('ai_model');
    if (configured && ALLOWED_TEXT_MODELS.has(configured)) {
      return configured;
    }
  } catch {
    // Fallback to default active model if setting lookup fails
  }
  return 'gemini-4-hydrogen';
}

function isTransientUpstreamError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    message.includes('503') ||
    message.includes('502') ||
    message.includes('504') ||
    message.includes('UNAVAILABLE') ||
    message.includes('429') ||
    message.includes('RESOURCE_EXHAUSTED') ||
    lower.includes('high demand') ||
    lower.includes('timeout') ||
    lower.includes('tempo limite') ||
    lower.includes('fetch failed') ||
    lower.includes('econnreset')
  );
}

function formatReadableAiError(rawMessage: string): string {
  if (rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('PERMISSION_DENIED')) {
    return 'A integração de IA está temporariamente indisponível por configuração de credencial.';
  }
  if (rawMessage.includes('GEMINI_API_KEY')) {
    return 'Serviço de IA aguardando configuração da chave de servidor.';
  }
  if (rawMessage.includes('tempo limite') || rawMessage.includes('timeout')) {
    return 'O provedor de inteligência artificial demorou mais que o esperado para responder. Tente novamente ou use o detalhamento Equilibrado.';
  }
  if (isTransientUpstreamError(rawMessage)) {
    return 'O provedor de inteligência artificial está com alta demanda temporária. Tente novamente em alguns segundos.';
  }
  return 'Não foi possível concluir o processamento com a IA no momento. Tente novamente em instantes.';
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(new Error('Tempo limite de resposta da IA excedido (timeout).'));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export interface RunDaxAiResult {
  outputText: string;
  analysis?: AnalyzerResult;
  modelUsed: string;
  latencyMs: number;
}

export async function runDaxAiEngine(params: {
  tool: ToolId;
  inputText: string;
  detailLevel: DetailLevel;
  category?: string;
  context?: AiPromptContext;
  userId?: number;
}): Promise<RunDaxAiResult> {
  const startedAt = Date.now();
  const primaryModel = await resolveActiveAiModel();
  const spec = buildAiPromptSpec(params);
  const ai = getGeminiClient();

  const modelsToTry =
    primaryModel === 'gemini-4-hydrogen'
      ? [
          'gemini-4-hydrogen',
          'gemini-3.5-flash-lite',
          'gemini-4-hydrogen',
          'gemini-3.5-flash-lite',
        ]
      : [
          'gemini-3.5-flash-lite',
          'gemini-4-hydrogen',
          'gemini-3.5-flash-lite',
        ];

  let lastError: unknown = null;

  for (let attempt = 0; attempt < modelsToTry.length; attempt++) {
    const currentModel = modelsToTry[attempt];
    try {
      const thinkingLevel =
        currentModel === 'gemini-4-hydrogen'
          ? params.detailLevel === 'exhaustive'
            ? ThinkingLevel.HIGH
            : ThinkingLevel.LOW
          : undefined;

      if (spec.isJsonAnalyzer) {
        const response = await withTimeout(
          ai.models.generateContent({
            model: currentModel,
            contents: spec.userPrompt,
            config: {
              systemInstruction: spec.systemInstruction,
              ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  score: {
                    type: Type.INTEGER,
                    description: 'Nota de qualidade geral de 0 a 100.',
                  },
                  strengths: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                    description: 'Pontos fortes do prompt.',
                  },
                  weaknesses: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                    description: 'Pontos fracos identificados.',
                  },
                  missingInfo: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                    description: 'Informações ausentes importantes.',
                  },
                  clarityIssues: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                    description: 'Problemas de clareza ou ambiguidade.',
                  },
                  suggestions: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                    description: 'Sugestões práticas de melhoria.',
                  },
                  improvedPreview: {
                    type: Type.STRING,
                    description: 'Versão completa e reescrita do prompt.',
                  },
                },
                required: [
                  'score',
                  'strengths',
                  'weaknesses',
                  'missingInfo',
                  'clarityIssues',
                  'suggestions',
                  'improvedPreview',
                ],
              },
            },
          }),
          DEFAULT_AI_TIMEOUT_MS
        );

        const rawText = (response.text ?? '').trim();
        if (!rawText) {
          throw new Error('O modelo de IA retornou uma resposta vazia.');
        }
        const analysis = parseAnalyzerResponse(rawText);
        const outputText = formatAnalyzerMarkdown(analysis);
        return {
          outputText,
          analysis,
          modelUsed: currentModel,
          latencyMs: Date.now() - startedAt,
        };
      }

      const response = await withTimeout(
        ai.models.generateContent({
          model: currentModel,
          contents: spec.userPrompt,
          config: {
            systemInstruction: spec.systemInstruction,
            ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
          },
        }),
        DEFAULT_AI_TIMEOUT_MS
      );

      const outputText = (response.text ?? '').trim();
      if (!outputText) {
        throw new Error('O modelo de IA retornou uma resposta vazia.');
      }

      return {
        outputText,
        modelUsed: currentModel,
        latencyMs: Date.now() - startedAt,
      };
    } catch (error: unknown) {
      lastError = error;
      const rawMessage = error instanceof Error ? error.message : String(error);
      if (isTransientUpstreamError(rawMessage) && attempt < modelsToTry.length - 1) {
        await delay(500 * Math.pow(2, attempt));
        continue;
      }
      break;
    }
  }

  const finalRawMessage =
    lastError instanceof Error ? lastError.message : 'Erro desconhecido na API de IA';
  const readableMessage = formatReadableAiError(finalRawMessage);

  await logSystemError({
    source: 'dax-ai-engine',
    message: finalRawMessage,
    statusCode: 502,
    userId: params.userId,
  });

  throw new Error(readableMessage, { cause: lastError });
}

export async function runAiPlaygroundPair(params: {
  tool: ToolId;
  inputText: string;
  detailLevelA: DetailLevel;
  detailLevelB: DetailLevel;
  category?: string;
  contextA?: AiPromptContext;
  contextB?: AiPromptContext;
  userId?: number;
}): Promise<{ variantA: RunDaxAiResult; variantB: RunDaxAiResult }> {
  const [variantA, variantB] = await Promise.all([
    runDaxAiEngine({
      tool: params.tool,
      inputText: params.inputText,
      detailLevel: params.detailLevelA,
      category: params.category,
      context: params.contextA,
      userId: params.userId,
    }),
    runDaxAiEngine({
      tool: params.tool,
      inputText: params.inputText,
      detailLevel: params.detailLevelB,
      category: params.category,
      context: params.contextB,
      userId: params.userId,
    }),
  ]);
  return { variantA, variantB };
}

export async function runDaxAssistant(params: {
  goal: string;
  planSlug: string;
  activeTool?: string;
  userId?: number;
}): Promise<{ assistant: DaxAssistantResult; modelUsed: string; latencyMs: number }> {
  const startedAt = Date.now();
  const primaryModel = await resolveActiveAiModel();
  const spec = buildAssistantPromptSpec(params);
  const ai = getGeminiClient();

  const modelsToTry =
    primaryModel === 'gemini-4-hydrogen'
      ? ['gemini-4-hydrogen', 'gemini-3.5-flash-lite', 'gemini-4-hydrogen']
      : ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'];

  let lastError: unknown = null;

  for (let attempt = 0; attempt < modelsToTry.length; attempt++) {
    const currentModel = modelsToTry[attempt];
    try {
      const thinkingLevel =
        currentModel === 'gemini-4-hydrogen' ? ThinkingLevel.LOW : undefined;

      const response = await withTimeout(
        ai.models.generateContent({
          model: currentModel,
          contents: spec.userPrompt,
          config: {
            systemInstruction: spec.systemInstruction,
            ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                diagnosis: {
                  type: Type.STRING,
                  description: 'Diagnóstico direto e objetivo sobre o pedido do usuário.',
                },
                recommendedTool: {
                  type: Type.STRING,
                  description:
                    'Uma das ferramentas: prompt_enhancer, response_enhancer, prompt_master ou prompt_analyzer.',
                },
                recommendedCategory: {
                  type: Type.STRING,
                  description: 'Especialidade recomendada caso a ferramenta seja prompt_master.',
                },
                suggestedDetailLevel: {
                  type: Type.STRING,
                  description: 'concise, balanced ou exhaustive.',
                },
                readyPrompt: {
                  type: Type.STRING,
                  description: 'Prompt completo e pronto para usar na ferramenta recomendada.',
                },
                quickTips: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Até 3 dicas práticas rápidas.',
                },
              },
              required: [
                'diagnosis',
                'recommendedTool',
                'suggestedDetailLevel',
                'readyPrompt',
                'quickTips',
              ],
            },
          },
        }),
        DEFAULT_AI_TIMEOUT_MS
      );

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        throw new Error('O modelo de IA retornou uma resposta vazia.');
      }

      const assistant = parseAssistantResponse(rawText);
      return {
        assistant,
        modelUsed: currentModel,
        latencyMs: Date.now() - startedAt,
      };
    } catch (error: unknown) {
      lastError = error;
      const rawMessage = error instanceof Error ? error.message : String(error);
      if (isTransientUpstreamError(rawMessage) && attempt < modelsToTry.length - 1) {
        await delay(500 * Math.pow(2, attempt));
        continue;
      }
      break;
    }
  }

  const finalRawMessage =
    lastError instanceof Error ? lastError.message : 'Erro desconhecido no DAX Assistant';
  const readableMessage = formatReadableAiError(finalRawMessage);

  await logSystemError({
    source: 'dax-assistant',
    message: finalRawMessage,
    statusCode: 502,
    userId: params.userId,
  });

  throw new Error(readableMessage, { cause: lastError });
}

export interface RunCreatorSiteAiResult extends ParsedCreatorSiteResult {
  modelUsed: string;
  latencyMs: number;
}

const CREATOR_SITE_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: {
      type: Type.STRING,
      description: 'Nome comercial curto do site criado.',
    },
    description: {
      type: Type.STRING,
      description: 'Resumo de 1 frase do propósito e estilo do site.',
    },
    summary: {
      type: Type.STRING,
      description: 'Explicação objetiva das páginas e recursos criados ou alterados.',
    },
    entryFile: {
      type: Type.STRING,
      description: 'Arquivo inicial, normalmente index.html.',
    },
    files: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          path: {
            type: Type.STRING,
            description: 'Caminho relativo do arquivo (ex: index.html, styles.css, app.js).',
          },
          content: {
            type: Type.STRING,
            description: 'Código-fonte completo do arquivo.',
          },
        },
        required: ['path', 'content'],
      },
      description: 'Lista completa de arquivos do projeto web.',
    },
  },
  required: ['title', 'description', 'summary', 'entryFile', 'files'],
};

async function executeCreatorSiteStructuredCall(params: {
  systemInstruction: string;
  userMessage: string;
  fallbackTitle: string;
  thinkingMode: 'generate' | 'edit';
  userId?: number;
}): Promise<RunCreatorSiteAiResult> {
  const startedAt = Date.now();
  const primaryModel = await resolveActiveAiModel();
  const ai = getGeminiClient();

  const modelsToTry =
    primaryModel === 'gemini-4-hydrogen'
      ? ['gemini-4-hydrogen', 'gemini-3.5-flash-lite', 'gemini-4-hydrogen']
      : ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'];

  let lastError: unknown = null;

  for (let attempt = 0; attempt < modelsToTry.length; attempt++) {
    const currentModel = modelsToTry[attempt];
    try {
      const thinkingLevel =
        currentModel === 'gemini-4-hydrogen'
          ? params.thinkingMode === 'generate'
            ? ThinkingLevel.HIGH
            : ThinkingLevel.LOW
          : undefined;

      const response = await withTimeout(
        ai.models.generateContent({
          model: currentModel,
          contents: params.userMessage,
          config: {
            systemInstruction: params.systemInstruction,
            ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
            responseMimeType: 'application/json',
            responseSchema: CREATOR_SITE_RESPONSE_SCHEMA,
          },
        }),
        CREATOR_SITE_TIMEOUT_MS
      );

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        throw new Error('O modelo de IA retornou uma resposta vazia.');
      }
      const parsed = parseCreatorSiteAiResponse(rawText, params.fallbackTitle);
      return {
        ...parsed,
        modelUsed: currentModel,
        latencyMs: Date.now() - startedAt,
      };
    } catch (error: unknown) {
      lastError = error;
      const rawMessage = error instanceof Error ? error.message : String(error);
      if (isTransientUpstreamError(rawMessage) && attempt < modelsToTry.length - 1) {
        await delay(600 * Math.pow(2, attempt));
        continue;
      }
      break;
    }
  }

  const finalRawMessage =
    lastError instanceof Error ? lastError.message : 'Erro desconhecido no Creator Sites';
  const readableMessage = formatReadableAiError(finalRawMessage);

  await logSystemError({
    source: 'creator-sites-ai',
    message: finalRawMessage,
    statusCode: 502,
    userId: params.userId,
  });

  throw new Error(readableMessage, { cause: lastError });
}

export async function generateCreatorSiteWithAi(params: {
  prompt: string;
  templateType: string;
  brandName?: string;
  primaryColor?: string;
  targetAudience?: string;
  visualStyle?: string;
  selectedFeatures?: string[];
  userId?: number;
}): Promise<RunCreatorSiteAiResult> {
  const { systemInstruction, userMessage } = buildCreatorSiteGenerationPrompt(params);
  return executeCreatorSiteStructuredCall({
    systemInstruction,
    userMessage,
    fallbackTitle: params.brandName || 'Projeto Web Studio',
    thinkingMode: 'generate',
    userId: params.userId,
  });
}

export async function editCreatorSiteWithAi(params: {
  instruction: string;
  title: string;
  currentFiles: CreatorSiteFile[];
  userId?: number;
}): Promise<RunCreatorSiteAiResult> {
  const { systemInstruction, userMessage } = buildCreatorSiteEditPrompt(params);
  return executeCreatorSiteStructuredCall({
    systemInstruction,
    userMessage,
    fallbackTitle: params.title,
    thinkingMode: 'edit',
    userId: params.userId,
  });
}

