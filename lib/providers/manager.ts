import { GeminiAdapter } from "./adapters/gemini";
import { OpenAICompatibleAdapter } from "./adapters/openai-compatible";
import {
  getCustomProviders,
  getFreeMode,
  getProviderBaseUrl,
  getProviderKeys,
} from "./config";
import { getModelRegistry } from "./registry";
import {
  type QuestionAnalysis,
  type RoutingMode,
  selectModelWithRouter,
} from "@/lib/router/agent-router";
import { verifyAnswer, type VerificationResult } from "@/lib/verification/verifier";
import type {
  ChatMessageInput,
  ModelInfo,
  ProviderAdapter,
  ProviderId,
} from "./types";

const providerCooldowns = new Map<
  ProviderId,
  { until: number; reason: string }
>();

export interface ProviderLatencyStat {
  provider: ProviderId;
  requests: number;
  successes: number;
  avgFirstTokenMs: number;
  avgTotalMs: number;
  lastError?: string;
}

const latencyStats = new Map<
  ProviderId,
  {
    requests: number;
    successes: number;
    totalFirstTokenMs: number;
    totalDurationMs: number;
    lastError?: string;
  }
>();

function recordLatency(
  provider: ProviderId,
  success: boolean,
  firstTokenMs?: number,
  totalMs?: number,
  errorMsg?: string,
) {
  const cur = latencyStats.get(provider) || {
    requests: 0,
    successes: 0,
    totalFirstTokenMs: 0,
    totalDurationMs: 0,
  };
  cur.requests += 1;
  if (success) {
    cur.successes += 1;
    if (typeof firstTokenMs === "number") cur.totalFirstTokenMs += firstTokenMs;
    if (typeof totalMs === "number") cur.totalDurationMs += totalMs;
    cur.lastError = undefined;
  } else if (errorMsg) {
    cur.lastError = errorMsg;
  }
  latencyStats.set(provider, cur);
}

export function getProviderLatencyStats(): ProviderLatencyStat[] {
  const out: ProviderLatencyStat[] = [];
  for (const [provider, s] of latencyStats.entries()) {
    out.push({
      provider,
      requests: s.requests,
      successes: s.successes,
      avgFirstTokenMs:
        s.successes > 0 ? Math.round(s.totalFirstTokenMs / s.successes) : 0,
      avgTotalMs:
        s.successes > 0 ? Math.round(s.totalDurationMs / s.successes) : 0,
      lastError: s.lastError,
    });
  }
  return out;
}

export function getCooldownsMap() {
  return providerCooldowns;
}

const DEFAULT_FALLBACK_ORDER: ProviderId[] = [
  "groq",
  "gemini",
  "nvidia",
  "openrouter",
  "mistral",
];

function getAdapterForProvider(
  providerId: ProviderId,
  providerName: string,
): ProviderAdapter {
  if (providerId === "gemini") {
    return new GeminiAdapter();
  }
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const defaultHeaders: Record<string, string> =
    providerId === "openrouter"
      ? {
          "HTTP-Referer": siteUrl,
          "X-Title": "AVEN AI",
        }
      : {};

  return new OpenAICompatibleAdapter({
    id: providerId,
    name: providerName,
    defaultHeaders,
  });
}

export interface StreamExecutionMeta {
  provider: ProviderId;
  providerName: string;
  model: string;
  modelName: string;
  pricing: ModelInfo["pricing"];
  routingMode: RoutingMode;
  taskType: QuestionAnalysis["taskType"];
  routingReason: string;
  selectionTimeMs: number;
  webSearchUsed: boolean;
  fallbackUsed: boolean;
  fallbackFrom?: string;
  fallbackReason?: string;
}

export interface StreamExecutionResult {
  meta: StreamExecutionMeta;
  firstTokenMs: number;
  totalMs: number;
  tokensPerSecond: number;
  verification: VerificationResult;
  fullText: string;
}

export interface ExecuteStreamOptions {
  requestedModel?: string;
  routingMode?: RoutingMode;
  analysis: QuestionAnalysis;
  webSearchUsed?: boolean;
  hasDocuments?: boolean;
  messages: ChatMessageInput[];
  systemInstruction: string;
  temperature: number;
  maxTokens?: number;
  autoFallback?: boolean;
  voiceMode?: boolean;
  fallbackOrder?: ProviderId[];
  signal?: AbortSignal;
  onMeta?: (meta: StreamExecutionMeta) => void;
  onToken?: (token: string) => void;
}

/**
 * Execute a streaming chat request with intelligent routing, key rotation,
 * automatic fallback, free-mode enforcement, vision validation, and answer verification.
 */
export async function executeChatStream(
  options: ExecuteStreamOptions,
): Promise<StreamExecutionResult> {
  const {
    requestedModel,
    routingMode = "auto",
    analysis,
    webSearchUsed = false,
    hasDocuments = false,
    messages,
    systemInstruction,
    temperature,
    maxTokens = 4096,
    autoFallback = true,
    voiceMode = false,
    fallbackOrder = DEFAULT_FALLBACK_ORDER,
    signal,
    onMeta,
    onToken,
  } = options;

  const freeMode = await getFreeMode();
  const { models } = await getModelRegistry({
    cooldowns: providerCooldowns,
    includeLiveDiscovery: false,
  });

  const hasImages = messages.some(
    (m) => m.role === "user" && m.images && m.images.length > 0,
  );

  // Check explicit requested model constraints in manual/preferred mode
  if (routingMode !== "auto" && requestedModel) {
    const exact = models.find(
      (m) => m.id === requestedModel || m.modelId === requestedModel,
    );
    if (!exact) {
      const err = new Error(
        `Model "${requestedModel}" was not found in the AVEN AI registry.`,
      ) as Error & { status?: number };
      err.status = 404;
      throw err;
    }
    if (freeMode && exact.pricing === "paid") {
      if (routingMode === "manual" || !autoFallback) {
        const err = new Error(
          `${exact.displayName} is a paid model and is blocked while Free-Only Mode is ON.`,
        ) as Error & { status?: number };
        err.status = 403;
        throw err;
      }
    }
    if (hasImages && !exact.capabilities.vision && (routingMode === "manual" || !autoFallback)) {
      const visionModels = models
        .filter((m) => m.available && m.capabilities.vision)
        .slice(0, 3)
        .map((m) => m.displayName);
      const err = new Error(
        `${exact.displayName} is text-only and cannot process image attachments.${
          visionModels.length > 0
            ? ` Try: ${visionModels.join(", ")}.`
            : ""
        }`,
      ) as Error & { status?: number };
      err.status = 400;
      throw err;
    }
  }

  const decision = selectModelWithRouter({
    mode: routingMode,
    requestedModelId: requestedModel,
    models,
    analysis,
    freeMode,
    hasImages,
    autoFallback,
    voiceMode,
    metrics: getProviderLatencyStats(),
    fallbackOrder,
  });

  if (!decision || decision.candidateModels.length === 0) {
    const err = new Error(
      hasImages
        ? "No configured vision-capable free models are currently available. Please add a Gemini or OpenRouter API key."
        : "No configured free AI providers are currently available. Please add an API key in Settings or .env.local.",
    ) as Error & { status?: number };
    err.status = 503;
    throw err;
  }

  const primary = decision.selectedModel;
  const candidates = decision.candidateModels;
  const customs = await getCustomProviders();

  let lastError: Error & { status?: number; retryable?: boolean } = new Error(
    "Failed to generate a response.",
  );
  let fallbackReason: string | undefined;

  const lastUserQuestion =
    [...messages].reverse().find((m) => m.role === "user")?.content || "";

  for (let i = 0; i < candidates.length; i++) {
    if (signal?.aborted) {
      throw new Error("Generation stopped by user.");
    }

    const candidate = candidates[i];
    const isFallback = candidate.id !== primary.id;
    const keys = await getProviderKeys(candidate.provider);
    if (keys.length === 0) continue;

    const baseUrl = await getProviderBaseUrl(candidate.provider);
    const customHeaders = candidate.provider.startsWith("custom:")
      ? customs.find((c) => `custom:${c.id}` === candidate.provider)
          ?.customHeaders
      : undefined;

    const adapter = getAdapterForProvider(
      candidate.provider,
      candidate.providerName,
    );

    for (let k = 0; k < keys.length; k++) {
      const apiKey = keys[k];
      const startTime = Date.now();
      let firstTokenAt: number | null = null;
      let fullText = "";
      let metaSent = false;

      try {
        const stream = adapter.streamChat(
          {
            modelId: candidate.modelId,
            messages,
            systemInstruction,
            temperature,
            maxTokens,
            signal,
          },
          apiKey,
          { baseUrl, customHeaders },
        );

        const meta: StreamExecutionMeta = {
          provider: candidate.provider,
          providerName: candidate.providerName,
          model: candidate.id,
          modelName: candidate.displayName,
          pricing: candidate.pricing,
          routingMode: decision.mode,
          taskType: analysis.taskType,
          routingReason: decision.reason,
          selectionTimeMs: decision.selectionTimeMs,
          webSearchUsed,
          fallbackUsed: isFallback,
          fallbackFrom: isFallback ? primary.displayName : undefined,
          fallbackReason: isFallback ? fallbackReason : undefined,
        };

        for await (const token of stream) {
          if (signal?.aborted) break;
          if (!metaSent) {
            metaSent = true;
            firstTokenAt = Date.now();
            onMeta?.(meta);
          }
          fullText += token;
          onToken?.(token);
        }

        if (signal?.aborted) {
          const totalMs = Date.now() - startTime;
          const firstTokenMs = firstTokenAt ? firstTokenAt - startTime : totalMs;
          const approxTokens = Math.max(1, Math.round(fullText.length / 4));
          const tps =
            totalMs > 0 ? Math.round((approxTokens / totalMs) * 1000) : 0;
          const verification = verifyAnswer({
            question: lastUserQuestion,
            answer: fullText,
            analysis,
            webSearchUsed,
            hasDocuments,
          });
          return {
            meta,
            firstTokenMs,
            totalMs,
            tokensPerSecond: tps,
            verification,
            fullText,
          };
        }

        if (!fullText.trim()) {
          throw Object.assign(
            new Error(`${candidate.displayName} returned an empty response.`),
            { status: 502, retryable: true },
          );
        }

        const totalMs = Date.now() - startTime;
        const firstTokenMs = firstTokenAt ? firstTokenAt - startTime : totalMs;
        const approxTokens = Math.max(1, Math.round(fullText.length / 4));
        const tps =
          totalMs > 0 ? Math.round((approxTokens / totalMs) * 1000) : 0;

        const verification = verifyAnswer({
          question: lastUserQuestion,
          answer: fullText,
          analysis,
          webSearchUsed,
          hasDocuments,
        });

        recordLatency(candidate.provider, true, firstTokenMs, totalMs);

        return {
          meta,
          firstTokenMs,
          totalMs,
          tokensPerSecond: tps,
          verification,
          fullText,
        };
      } catch (err) {
        if (signal?.aborted) {
          throw new Error("Generation stopped by user.");
        }

        const typedErr = err as Error & {
          status?: number;
          retryable?: boolean;
          retryAfterMs?: number;
        };
        lastError = typedErr;
        recordLatency(
          candidate.provider,
          false,
          undefined,
          undefined,
          typedErr.message,
        );

        if (firstTokenAt !== null && fullText.length > 0) {
          throw typedErr;
        }

        if (
          (typedErr.status === 401 || typedErr.status === 403) &&
          k + 1 < keys.length
        ) {
          continue;
        }

        if (typedErr.retryable === false) {
          if (!autoFallback || routingMode === "manual") {
            throw typedErr;
          }
        }

        if (typedErr.status === 429 || typedErr.status === 503 || typedErr.status === 402) {
          const cooldownMs = typedErr.retryAfterMs ?? 20_000;
          providerCooldowns.set(candidate.provider, {
            until: Date.now() + cooldownMs,
            reason: typedErr.message,
          });
        }

        fallbackReason = typedErr.message;
        if (typedErr.status === 429 && k + 1 < keys.length) {
          continue;
        }
        break;
      }
    }
  }

  throw lastError;
}
