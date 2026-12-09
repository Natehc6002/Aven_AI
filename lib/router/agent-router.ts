import type { ModelInfo, ProviderId } from "@/lib/providers/types";

export type RoutingMode = "auto" | "manual" | "preferred";

export type TaskType =
  | "simple"
  | "coding"
  | "math"
  | "reasoning"
  | "document"
  | "vision"
  | "research"
  | "comparison"
  | "definition";

export interface QuestionAnalysis {
  taskType: TaskType;
  complexity: "low" | "medium" | "high";
  requiresCalculation: boolean;
  needsWebResearch: boolean;
  isMultiPart: boolean;
  isAmbiguous: boolean;
  formattingGuidance: string;
}

export interface ProviderReliabilityMetric {
  provider: ProviderId;
  requests: number;
  successes: number;
  avgFirstTokenMs: number;
  avgTotalMs: number;
}

export interface RoutingDecision {
  mode: RoutingMode;
  analysis: QuestionAnalysis;
  selectedModel: ModelInfo;
  candidateModels: ModelInfo[];
  reason: string;
  selectionTimeMs: number;
}

export function analyzeQuestion(options: {
  text: string;
  hasImages: boolean;
  hasDocuments: boolean;
}): QuestionAnalysis {
  const { text, hasImages, hasDocuments } = options;
  const q = text.trim();
  const lower = q.toLowerCase();

  const isMultiPart =
    (q.match(/\?/g) || []).length > 1 ||
    /\b(and also|additionally|secondly|part 1|part 2|1\.|2\.)\b/i.test(q);

  const isAmbiguous =
    q.split(/\s+/).length <= 2 &&
    !hasImages &&
    !hasDocuments &&
    !/^(hi|hello|hey|thanks|thank you|ok)$/i.test(lower);

  const requiresCalculation =
    /\b(calculate|compute|solve|equation|derivative|integral|probability|percent|percentage|sum|average|factorial|modulus|sqrt)\b/i.test(
      lower,
    ) || /(\d+\s*[\+\-\*\/\^%]\s*\d+)/.test(q);

  const isCoding =
    /\b(code|typescript|javascript|python|java|c\+\+|rust|sql|react|next\.js|api|bug|debug|error|exception|stack trace|function|algorithm|regex|dockerfile|html|css)\b/i.test(
      lower,
    ) || /```/.test(q);

  const isComparison =
    /\b(compare|comparison|vs\.?|versus|difference between|pros and cons|trade-?offs)\b/i.test(
      lower,
    );

  const isDefinition =
    /^(what is|what are|define|meaning of|explain what)\b/i.test(lower);

  const isPureGreeting =
    /^(hi+|hello+|hey+|good\s+(morning|afternoon|evening)|how are you|thanks|thank you|ok|okay|bye|who are you|what can you do)[!?. ]*$/i.test(
      lower,
    );

  const isPureTimeDateQuery =
    /\b(what time|current time|time is it|today'?s date|what date|what day is|current date)\b/i.test(
      lower,
    ) && !/\b(weather|news|price|stock|rate)\b/i.test(lower);

  const needsWebResearch =
    !hasImages &&
    !hasDocuments &&
    !isPureGreeting &&
    !isPureTimeDateQuery &&
    !isCoding &&
    !requiresCalculation &&
    (/https?:\/\/[^\s]+/i.test(q) ||
      /\b(latest|current|current affairs|today|today's|now|live|recent|news|headline|headlines|price|how much is|stock|bitcoin|btc|eth|solana|crypto|exchange rate|usd|inr|weather|temperature|forecast|who is|who won|winner|what happened|what is happening|cricket|ipl|match|score|election|prime minister|president|ceo of|released|version of|search|look up|find online|article|articles|scrape|internet|real[- ]?time|2025|2026|yesterday|this week|this month|this year)\b/i.test(
        lower,
      ));

  const isReasoning =
    /\b(why|analyze|evaluate|design|architect|prove|strategy|tradeoff|step by step|reasoning|logic|puzzle)\b/i.test(
      lower,
    ) || q.length > 220;

  let taskType: TaskType = "simple";
  if (hasImages) taskType = "vision";
  else if (hasDocuments) taskType = "document";
  else if (requiresCalculation) taskType = "math";
  else if (isCoding) taskType = "coding";
  else if (isComparison) taskType = "comparison";
  else if (needsWebResearch) taskType = "research";
  else if (isDefinition) taskType = "definition";
  else if (isReasoning) taskType = "reasoning";

  let complexity: "low" | "medium" | "high" = "low";
  if (
    taskType === "reasoning" ||
    taskType === "coding" ||
    taskType === "math" ||
    taskType === "document" ||
    isMultiPart ||
    q.length > 180
  ) {
    complexity = "high";
  } else if (
    taskType === "comparison" ||
    taskType === "research" ||
    taskType === "vision" ||
    taskType === "definition" ||
    q.length > 60
  ) {
    complexity = "medium";
  }

  let formattingGuidance =
    "Answer directly and concisely without unnecessary filler.";
  switch (taskType) {
    case "definition":
      formattingGuidance =
        "Start with a clear, direct 1-2 sentence definition, followed by a concise explanation and example if helpful.";
      break;
    case "comparison":
      formattingGuidance =
        "Present a structured comparison table highlighting key differences, followed by a brief recommendation.";
      break;
    case "coding":
      formattingGuidance =
        "Explain the approach or root cause clearly, then provide clean, working, syntax-highlighted code.";
      break;
    case "math":
      formattingGuidance =
        "Show each calculation step clearly, verify arithmetic carefully, and state the final answer explicitly.";
      break;
    case "document":
      formattingGuidance =
        "Ground your answer strictly in the uploaded document chunks, cite file names and page/section numbers, and state clearly if the document does not contain the answer.";
      break;
    case "research":
      formattingGuidance =
        "Use the retrieved web/reference context when available, include source links, and clearly distinguish verified facts from uncertainty.";
      break;
    case "reasoning":
      formattingGuidance =
        "Break down the reasoning logically, address every part of the question, and avoid unsupported assumptions.";
      break;
    case "vision":
      formattingGuidance =
        "Describe only what is clearly visible in the image(s). If any part is unreadable or unclear, state that honestly.";
      break;
    default:
      formattingGuidance =
        "Be accurate, direct, and concise. Ask a brief clarifying question if the request is genuinely ambiguous.";
  }

  return {
    taskType,
    complexity,
    requiresCalculation,
    needsWebResearch,
    isMultiPart,
    isAmbiguous,
    formattingGuidance,
  };
}

function scoreModelForTask(
  model: ModelInfo,
  analysis: QuestionAnalysis,
  metricsMap: Map<ProviderId, ProviderReliabilityMetric>,
  voiceMode = false,
): number {
  let score = 50;

  // Pricing preference (prefer truly free $0 models slightly when tied)
  if (model.pricing === "free") score += 6;
  else if (model.pricing === "free-tier") score += 4;
  else if (model.pricing === "trial-credit") score += 2;

  const idLower = model.modelId.toLowerCase();

  // Task suitability — prioritize sub-second Groq (Qwen 3.8 27B / GPT-OSS 120B) for both Voice & Chat
  if (model.provider === "groq") {
    score += 40;
  } else if (model.provider === "openrouter") {
    score -= 15; // OpenRouter free auto-router is slower (5-15s) and less consistent
  }

  if (
    voiceMode ||
    analysis.taskType === "simple" ||
    analysis.taskType === "research" ||
    analysis.taskType === "definition" ||
    analysis.taskType === "comparison" ||
    analysis.complexity === "low"
  ) {
    if (idLower.includes("qwen3.8-27b")) {
      score += 55;
    } else if (idLower.includes("gpt-oss-120b")) {
      score += 45;
    } else if (idLower.endsWith("-20b") || idLower.includes("/gpt-oss-20b")) {
      score += 35;
    } else if (idLower.includes("lite") || idLower.includes("flash")) {
      score += 20;
    }
  } else if (
    analysis.taskType === "coding" ||
    analysis.taskType === "math" ||
    analysis.taskType === "reasoning"
  ) {
    if (idLower.includes("gpt-oss-120b")) {
      score += 55;
    } else if (idLower.includes("qwen3.8-27b")) {
      score += 45;
    } else if (
      idLower.includes("3.5-flash") ||
      idLower.includes("3.8-flash") ||
      idLower.includes("hydrogen") ||
      idLower.includes("ultra")
    ) {
      score += 25;
    }
  } else if (analysis.taskType === "document") {
    if (model.contextWindow >= 250_000) score += 20;
    if (model.contextWindow >= 1_000_000) score += 10;
  }

  if (analysis.taskType === "vision" && model.capabilities.vision) {
    score += 25;
  }

  // Historical reliability & observed latency from actual runs
  const stat = metricsMap.get(model.provider);
  if (stat && stat.requests > 0) {
    const successRate = stat.successes / stat.requests;
    score += Math.round((successRate - 0.5) * 40); // +20 for 100% reliability, -20 for 0%
    if (stat.avgTotalMs > 0 && stat.avgTotalMs < 4000) score += 6;
    if (stat.avgTotalMs > 15000) score -= 6;
  }

  return score;
}

export function selectModelWithRouter(options: {
  mode: RoutingMode;
  requestedModelId?: string;
  models: ModelInfo[];
  analysis: QuestionAnalysis;
  freeMode: boolean;
  hasImages: boolean;
  autoFallback: boolean;
  voiceMode?: boolean;
  metrics: ProviderReliabilityMetric[];
  fallbackOrder: ProviderId[];
}): RoutingDecision | null {
  const start = Date.now();
  const {
    mode,
    requestedModelId,
    models,
    analysis,
    freeMode,
    hasImages,
    autoFallback,
    voiceMode = false,
    metrics,
    fallbackOrder,
  } = options;

  const metricsMap = new Map(metrics.map((m) => [m.provider, m]));

  const eligible = models.filter((m) => {
    if (!m.available) return false;
    if (freeMode && m.pricing === "paid") return false;
    if (hasImages && !m.capabilities.vision) return false;
    return true;
  });

  if (eligible.length === 0) return null;

  // Manual or Preferred mode: start with user's chosen model if found
  const requested = requestedModelId
    ? models.find(
        (m) => m.id === requestedModelId || m.modelId === requestedModelId,
      )
    : undefined;

  if (mode === "manual" && requested) {
    return {
      mode,
      analysis,
      selectedModel: requested,
      candidateModels: [requested],
      reason: `Manual mode: using ${requested.displayName}`,
      selectionTimeMs: Date.now() - start,
    };
  }

  // Score all eligible models for Auto mode (or fallback ranking for Preferred mode)
  const ranked = [...eligible].sort((a, b) => {
    const diff =
      scoreModelForTask(b, analysis, metricsMap, voiceMode) -
      scoreModelForTask(a, analysis, metricsMap, voiceMode);
    if (diff !== 0) return diff;
    const idxA = fallbackOrder.indexOf(a.provider);
    const idxB = fallbackOrder.indexOf(b.provider);
    return (idxA === -1 ? 999 : idxA) - (idxB === -1 ? 999 : idxB);
  });

  if (mode === "preferred" && requested && requested.available) {
    const candidates = autoFallback
      ? [requested, ...ranked.filter((m) => m.provider !== requested.provider)]
      : [requested];
    return {
      mode,
      analysis,
      selectedModel: requested,
      candidateModels: candidates.slice(0, 5),
      reason: `Preferred model: ${requested.displayName}`,
      selectionTimeMs: Date.now() - start,
    };
  }

  // Auto Mode: allow up to 2 fast Groq models + 1 per other provider for reliable fallback
  const selected = ranked[0];
  const candidates: ModelInfo[] = [selected];
  if (autoFallback) {
    const providerCounts = new Map<ProviderId, number>([[selected.provider, 1]]);
    for (const m of ranked.slice(1)) {
      const cnt = providerCounts.get(m.provider) || 0;
      const limit = m.provider === "groq" ? 2 : 1;
      if (cnt < limit) {
        providerCounts.set(m.provider, cnt + 1);
        candidates.push(m);
      }
      if (candidates.length >= 6) break;
    }
  }

  return {
    mode: "auto",
    analysis,
    selectedModel: selected,
    candidateModels: candidates,
    reason: `Auto-routed for ${analysis.taskType} (${analysis.complexity} complexity) → ${selected.displayName}`,
    selectionTimeMs: Date.now() - start,
  };
}
