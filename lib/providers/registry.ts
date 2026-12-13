import {
  getAllProviderStatuses,
  getCustomProviders,
  getFreeMode,
} from "./config";
import type {
  ModelInfo,
  ProviderId,
  ProviderRuntimeStatus,
} from "./types";

interface OpenRouterApiModel {
  id: string;
  name?: string;
  context_length?: number;
  pricing?: {
    prompt?: string;
    completion?: string;
  };
  architecture?: {
    modality?: string;
  };
  supported_parameters?: string[];
}

const STATIC_MODELS: Array<Omit<ModelInfo, "available" | "unavailableReason">> = [
  // Google Gemini
  {
    id: "gemini:gemini-3.5-flash",
    modelId: "gemini-3.5-flash",
    displayName: "Gemini 3.5 Flash",
    provider: "gemini",
    providerName: "Google Gemini",
    pricing: "free-tier",
    pricingNote: "Free tier (RPM/RPD limits)",
    contextWindow: 1048576,
    capabilities: { streaming: true, vision: true, toolCalling: true },
  },
  {
    id: "gemini:gemini-3.5-flash-lite",
    modelId: "gemini-3.5-flash-lite",
    displayName: "Gemini 3.5 Flash Lite",
    provider: "gemini",
    providerName: "Google Gemini",
    pricing: "free-tier",
    pricingNote: "Free tier (high speed)",
    contextWindow: 1048576,
    capabilities: { streaming: true, vision: true, toolCalling: true },
  },
  {
    id: "gemini:gemini-3.8-flash",
    modelId: "gemini-3.8-flash",
    displayName: "Gemini 3.8 Flash",
    provider: "gemini",
    providerName: "Google Gemini",
    pricing: "free-tier",
    pricingNote: "Free tier",
    contextWindow: 1048576,
    capabilities: { streaming: true, vision: true, toolCalling: true },
  },
  {
    id: "gemini:gemini-4-hydrogen",
    modelId: "gemini-4-hydrogen",
    displayName: "Gemini 4 Hydrogen",
    provider: "gemini",
    providerName: "Google Gemini",
    pricing: "free-tier",
    pricingNote: "Free tier",
    contextWindow: 1048576,
    capabilities: { streaming: true, vision: true, toolCalling: true },
  },
  {
    id: "gemini:gemma-4-31b-it",
    modelId: "gemma-4-31b-it",
    displayName: "Gemma 4 31B IT",
    provider: "gemini",
    providerName: "Google Gemini",
    pricing: "free-tier",
    pricingNote: "Free tier",
    contextWindow: 262144,
    capabilities: { streaming: true, vision: true, toolCalling: false },
  },

  // OpenRouter (fallback list if live catalog fetch fails)
  {
    id: "openrouter:openrouter/free",
    modelId: "openrouter/free",
    displayName: "OpenRouter Free Auto",
    provider: "openrouter",
    providerName: "OpenRouter",
    pricing: "free",
    pricingNote: "$0/token free router",
    contextWindow: 200000,
    capabilities: { streaming: true, vision: true, toolCalling: false },
  },
  {
    id: "openrouter:google/gemma-4-31b-it:free",
    modelId: "google/gemma-4-31b-it:free",
    displayName: "Gemma 4 31B (Free)",
    provider: "openrouter",
    providerName: "OpenRouter",
    pricing: "free",
    pricingNote: "$0/token",
    contextWindow: 262144,
    capabilities: { streaming: true, vision: true, toolCalling: false },
  },
  {
    id: "openrouter:nvidia/nemotron-3.5-super-vl:free",
    modelId: "nvidia/nemotron-3.5-super-vl:free",
    displayName: "Nemotron 3.5 Super VL (Free)",
    provider: "openrouter",
    providerName: "OpenRouter",
    pricing: "free",
    pricingNote: "$0/token",
    contextWindow: 1000000,
    capabilities: { streaming: true, vision: true, toolCalling: true },
  },
  {
    id: "openrouter:nvidia/nemotron-3.5-lightning:free",
    modelId: "nvidia/nemotron-3.5-lightning:free",
    displayName: "Nemotron 3.5 Lightning (Free)",
    provider: "openrouter",
    providerName: "OpenRouter",
    pricing: "free",
    pricingNote: "$0/token",
    contextWindow: 1000000,
    capabilities: { streaming: true, vision: false, toolCalling: true },
  },

  // Groq (Verified Active Models)
  {
    id: "groq:openai/gpt-oss-120b",
    modelId: "openai/gpt-oss-120b",
    displayName: "GPT-OSS 120B (Groq)",
    provider: "groq",
    providerName: "Groq",
    pricing: "free-tier",
    pricingNote: "Free tier (high reasoning)",
    contextWindow: 131072,
    capabilities: { streaming: true, vision: false, toolCalling: true },
  },
  {
    id: "groq:qwen/qwen3.8-27b",
    modelId: "qwen/qwen3.8-27b",
    displayName: "Qwen 3.8 27B (Groq)",
    provider: "groq",
    providerName: "Groq",
    pricing: "free-tier",
    pricingNote: "Free tier (fast)",
    contextWindow: 131072,
    capabilities: { streaming: true, vision: false, toolCalling: true },
  },
  {
    id: "groq:openai/gpt-oss-20b",
    modelId: "openai/gpt-oss-20b",
    displayName: "GPT-OSS 20B (Groq)",
    provider: "groq",
    providerName: "Groq",
    pricing: "free-tier",
    pricingNote: "Free tier (ultra-fast)",
    contextWindow: 131072,
    capabilities: { streaming: true, vision: false, toolCalling: true },
  },

  // Mistral
  {
    id: "mistral:mistral-small-latest",
    modelId: "mistral-small-latest",
    displayName: "Mistral Small",
    provider: "mistral",
    providerName: "Mistral AI",
    pricing: "free-tier",
    pricingNote: "Free experiment tier (requires budget if 402)",
    contextWindow: 128000,
    capabilities: { streaming: true, vision: false, toolCalling: true },
  },
  {
    id: "mistral:open-mistral-nemo",
    modelId: "open-mistral-nemo",
    displayName: "Mistral Nemo",
    provider: "mistral",
    providerName: "Mistral AI",
    pricing: "free-tier",
    pricingNote: "Free experiment tier",
    contextWindow: 128000,
    capabilities: { streaming: true, vision: false, toolCalling: false },
  },

  // NVIDIA NIM (Verified Active Models)
  {
    id: "nvidia:nvidia/nemotron-3.5-lightning-30b-a3b",
    modelId: "nvidia/nemotron-3.5-lightning-30b-a3b",
    displayName: "Nemotron 3.5 Lightning 30B (NIM)",
    provider: "nvidia",
    providerName: "NVIDIA NIM",
    pricing: "trial-credit",
    pricingNote: "Free NIM developer credits",
    contextWindow: 128000,
    capabilities: { streaming: true, vision: false, toolCalling: true },
  },
  {
    id: "nvidia:nvidia/nemotron-3.5-super-vl-120b-a12b",
    modelId: "nvidia/nemotron-3.5-super-vl-120b-a12b",
    displayName: "Nemotron 3.5 Super VL 120B (NIM)",
    provider: "nvidia",
    providerName: "NVIDIA NIM",
    pricing: "trial-credit",
    pricingNote: "Free NIM developer credits (vision)",
    contextWindow: 128000,
    capabilities: { streaming: true, vision: true, toolCalling: true },
  },
  {
    id: "nvidia:nvidia/nemotron-3-ultra-550b-a55b",
    modelId: "nvidia/nemotron-3-ultra-550b-a55b",
    displayName: "Nemotron 3 Ultra 550B (NIM)",
    provider: "nvidia",
    providerName: "NVIDIA NIM",
    pricing: "trial-credit",
    pricingNote: "Free NIM developer credits",
    contextWindow: 128000,
    capabilities: { streaming: true, vision: false, toolCalling: true },
  },
];

let openRouterCache: {
  models: Array<Omit<ModelInfo, "available" | "unavailableReason">>;
  fetchedAt: number;
} | null = null;

async function fetchOpenRouterFreeModels(): Promise<
  Array<Omit<ModelInfo, "available" | "unavailableReason">>
> {
  const now = Date.now();
  if (openRouterCache && now - openRouterCache.fetchedAt < 5 * 60_000) {
    return openRouterCache.models;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const res = await fetch("https://openrouter.ai/api/v1/models", {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return [];

    const data = (await res.json()) as { data?: OpenRouterApiModel[] };
    const freeModels = (data.data || [])
      .filter((m) => {
        if (!m.pricing) return false;
        const p = parseFloat(m.pricing.prompt ?? "1");
        const c = parseFloat(m.pricing.completion ?? "1");
        return p === 0 && c === 0;
      })
      .map((m) => {
        const modality = m.architecture?.modality || "text->text";
        const hasVision = modality.includes("image");
        const hasTools = Boolean(m.supported_parameters?.includes("tools"));
        return {
          id: `openrouter:${m.id}`,
          modelId: m.id,
          displayName: (m.name || m.id).replace(/\s*\(free\)\s*/i, "").trim() + " (Free)",
          provider: "openrouter" as const,
          providerName: "OpenRouter",
          pricing: "free" as const,
          pricingNote: "$0/token verified",
          contextWindow: m.context_length || 128000,
          capabilities: {
            streaming: true,
            vision: hasVision,
            toolCalling: hasTools,
          },
        };
      });

    if (freeModels.length > 0) {
      openRouterCache = { models: freeModels, fetchedAt: now };
    }
    return freeModels;
  } catch {
    return [];
  }
}

export async function getModelRegistry(options?: {
  cooldowns?: Map<ProviderId, { until: number; reason: string }>;
  includeLiveDiscovery?: boolean;
}): Promise<{
  models: ModelInfo[];
  providers: ProviderRuntimeStatus[];
  freeMode: boolean;
}> {
  const [providers, freeMode, customs, liveOpenRouter] = await Promise.all([
    getAllProviderStatuses(options?.cooldowns),
    getFreeMode(),
    getCustomProviders(),
    options?.includeLiveDiscovery !== false
      ? fetchOpenRouterFreeModels()
      : Promise.resolve([]),
  ]);

  const statusMap = new Map<ProviderId, ProviderRuntimeStatus>(
    providers.map((p) => [p.id, p]),
  );

  // Merge static models with live OpenRouter free models (deduped by id)
  const mergedMap = new Map<
    string,
    Omit<ModelInfo, "available" | "unavailableReason">
  >();

  for (const m of STATIC_MODELS) {
    mergedMap.set(m.id, m);
  }
  for (const m of liveOpenRouter) {
    if (!mergedMap.has(m.id)) {
      mergedMap.set(m.id, m);
    }
  }

  for (const cp of customs) {
    const pid: ProviderId = `custom:${cp.id}`;
    const id = `${pid}:${cp.modelId}`;
    mergedMap.set(id, {
      id,
      modelId: cp.modelId,
      displayName: `${cp.name} (${cp.modelId})`,
      provider: pid,
      providerName: cp.name,
      pricing: cp.pricing,
      pricingNote: cp.pricing === "paid" ? "Custom (Paid)" : "Custom OpenAI-Compatible",
      contextWindow: cp.contextWindow || 128000,
      capabilities: {
        streaming: cp.supportsStreaming,
        vision: cp.supportsVision,
        toolCalling: false,
      },
    });
  }

  const models: ModelInfo[] = [];
  for (const raw of mergedMap.values()) {
    const provStatus = statusMap.get(raw.provider);
    let available = true;
    let unavailableReason: string | undefined;

    if (!provStatus?.hasKey) {
      available = false;
      unavailableReason = `Missing API key for ${raw.providerName}`;
    } else if (!provStatus.enabled) {
      available = false;
      unavailableReason = `${raw.providerName} is disabled in Settings`;
    } else if (freeMode && raw.pricing === "paid") {
      available = false;
      unavailableReason = "Blocked by Free-Only Mode";
    } else if (provStatus.cooldownUntil && provStatus.cooldownUntil > Date.now()) {
      available = false;
      unavailableReason = provStatus.lastError || "Temporarily rate-limited";
    }

    models.push({
      ...raw,
      available,
      unavailableReason,
    });
  }

  return { models, providers, freeMode };
}

/**
 * Resolve a model identifier (either full `provider:modelId` or legacy bare `modelId`)
 * to its ModelInfo in the registry.
 */
export function resolveModelInRegistry(
  requestedModel: string | undefined,
  models: ModelInfo[],
): ModelInfo | undefined {
  if (!requestedModel || !requestedModel.trim()) {
    return models.find((m) => m.available) || models[0];
  }
  const q = requestedModel.trim();
  return (
    models.find((m) => m.id === q) ||
    models.find((m) => m.modelId === q) ||
    undefined
  );
}
