import { GeminiAdapter } from "./adapters/gemini";
import { OpenAICompatibleAdapter } from "./adapters/openai-compatible";
import {
  getCustomProviders,
  getFreeMode,
  getProviderBaseUrl,
  getProviderKeys,
} from "./config";
import { getModelRegistry, resolveModelInRegistry } from "./registry";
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
  "gemini",
  "openrouter",
  "groq",
  "mistral",
  "nvidia",
  "mimo",
  "cloudflare",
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
  fallbackUsed: boolean;
  fallbackFrom?: string;
  fallbackReason?: string;
}

export interface StreamExecutionResult {
  meta: StreamExecutionMeta;
  firstTokenMs: number;
  totalMs: number;
  tokensPerSecond: number;
  fullText: string;
}

export interface ExecuteStreamOptions {
  requestedModel?: string;
  messages: ChatMessageInput[];
  systemInstruction: string;
  temperature: number;
  maxTokens?: number;
  autoFallback?: boolean;
  fallbackOrder?: ProviderId[];
  signal?: AbortSignal;
  onMeta?: (meta: StreamExecutionMeta) => void;
  onToken?: (token: string) => void;
}

/**
 * Execute a streaming chat request with key rotation, automatic fallback,
 * free-mode enforcement, vision validation, and latency measurement.
 */
export async function executeChatStream(
  options: ExecuteStreamOptions,
): Promise<StreamExecutionResult> {
  const {
    requestedModel,
    messages,
    systemInstruction,
    temperature,
    maxTokens = 4096,
    autoFallback = true,
    fallbackOrder = DEFAULT_FALLBACK_ORDER,
    signal,
    onMeta,
    onToken,
  } = options;

  const freeMode = await getFreeMode();
  const { models } = await getModelRegistry({
    cooldowns: providerCooldowns,
    includeLiveDiscovery: true,
  });

  const hasImages = messages.some(
    (m) => m.role === "user" && m.images && m.images.length > 0,
  );

  const primary = resolveModelInRegistry(requestedModel, models);
  if (!primary) {
    const err = new Error(
      `Model "${requestedModel || "default"}" was not found in the AVEN AI registry.`,
    ) as Error & { status?: number };
    err.status = 404;
    throw err;
  }

  if (freeMode && primary.pricing === "paid") {
    const err = new Error(
      `${primary.displayName} is a paid model and is blocked while Free-Only Mode is ON. Switch to a free model or disable Free-Only Mode in Settings.`,
    ) as Error & { status?: number };
    err.status = 403;
    throw err;
  }

  if (hasImages && !primary.capabilities.vision) {
    const visionModels = models
      .filter((m) => m.available && m.capabilities.vision)
      .slice(0, 4)
      .map((m) => m.displayName);
    const suggestion =
      visionModels.length > 0
        ? ` Try a vision-capable model such as: ${visionModels.join(", ")}.`
        : " Please select a vision-capable model.";
    const err = new Error(
      `${primary.displayName} is text-only and cannot process image attachments.${suggestion}`,
    ) as Error & { status?: number };
    err.status = 400;
    throw err;
  }

  // Build candidate list: primary first, then eligible fallbacks if autoFallback is enabled
  const candidates: ModelInfo[] = [];
  if (primary.available) {
    candidates.push(primary);
  }

  if (autoFallback) {
    const orderScore = (pid: ProviderId) => {
      const idx = fallbackOrder.indexOf(pid);
      return idx === -1 ? 999 : idx;
    };

    const fallbacks = models
      .filter((m) => {
        if (m.id === primary.id) return false;
        if (!m.available) return false;
        if (freeMode && m.pricing === "paid") return false;
        if (hasImages && !m.capabilities.vision) return false;
        return true;
      })
      .sort((a, b) => orderScore(a.provider) - orderScore(b.provider));

    // Keep at most 1 model per fallback provider (plus up to 5 total attempts)
    const seenProviders = new Set<ProviderId>(
      primary.available ? [primary.provider] : [],
    );
    for (const fb of fallbacks) {
      if (!seenProviders.has(fb.provider)) {
        seenProviders.add(fb.provider);
        candidates.push(fb);
      }
      if (candidates.length >= 5) break;
    }
  }

  if (candidates.length === 0) {
    const err = new Error(
      primary.unavailableReason ||
        "No configured free AI providers are currently available. Please add an API key in Settings or .env.local.",
    ) as Error & { status?: number };
    err.status = 503;
    throw err;
  }

  const customs = await getCustomProviders();
  let lastError: Error & { status?: number; retryable?: boolean } = new Error(
    "Failed to generate a response.",
  );
  let fallbackReason: string | undefined;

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

    // Try each key configured for this provider (key rotation)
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
          return {
            meta,
            firstTokenMs,
            totalMs,
            tokensPerSecond: tps,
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

        recordLatency(candidate.provider, true, firstTokenMs, totalMs);

        return {
          meta,
          firstTokenMs,
          totalMs,
          tokensPerSecond: tps,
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
        recordLatency(candidate.provider, false, undefined, undefined, typedErr.message);

        // If tokens were already streamed to the client, do NOT silently switch mid-response
        if (firstTokenAt !== null && fullText.length > 0) {
          throw typedErr;
        }

        // If 401/403 and there is another key for this provider, try the next key
        if (
          (typedErr.status === 401 || typedErr.status === 403) &&
          k + 1 < keys.length
        ) {
          continue;
        }

        // Non-retryable error (e.g. 400 Bad Request, or 401/403 with no other keys)
        if (typedErr.retryable === false) {
          if (!autoFallback || typedErr.status === 400) {
            throw typedErr;
          }
        }

        // Record temporary cooldown for 429 / 503
        if (typedErr.status === 429 || typedErr.status === 503) {
          const cooldownMs = typedErr.retryAfterMs ?? 20_000;
          providerCooldowns.set(candidate.provider, {
            until: Date.now() + cooldownMs,
            reason: typedErr.message,
          });
        }

        fallbackReason = typedErr.message;
        // If 429 and there's another key for the same provider, try it before switching provider
        if (typedErr.status === 429 && k + 1 < keys.length) {
          continue;
        }
        break;
      }
    }
  }

  throw lastError;
}
