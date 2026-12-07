export type BuiltinProviderId =
  | "gemini"
  | "openrouter"
  | "groq"
  | "mistral"
  | "nvidia"
  | "mimo"
  | "cloudflare"
  | "xai";

export type ProviderId = BuiltinProviderId | `custom:${string}`;

export type PricingClassification =
  | "free"
  | "free-tier"
  | "trial-credit"
  | "paid";

export interface ModelCapabilities {
  streaming: boolean;
  vision: boolean;
  toolCalling: boolean;
}

export interface ModelInfo {
  id: string; // Globally unique ID, e.g. "gemini:gemini-3.5-flash" or "openrouter:openrouter/free"
  modelId: string; // Raw model ID sent to the provider API
  displayName: string;
  provider: ProviderId;
  providerName: string;
  pricing: PricingClassification;
  pricingNote?: string;
  contextWindow: number;
  capabilities: ModelCapabilities;
  available: boolean;
  unavailableReason?: string;
}

export interface ImageAttachmentInput {
  name: string;
  mimeType: string;
  dataUrl: string; // data:image/...;base64,...
}

export interface ChatMessageInput {
  role: "user" | "assistant" | "system";
  content: string;
  images?: ImageAttachmentInput[];
}

export interface ProviderStreamRequest {
  modelId: string;
  messages: ChatMessageInput[];
  systemInstruction: string;
  temperature: number;
  maxTokens?: number;
  signal?: AbortSignal;
}

export interface MappedProviderError {
  status: number;
  message: string;
  retryable: boolean;
  retryAfterMs?: number;
}

export interface ProviderAdapter {
  id: ProviderId;
  name: string;
  streamChat(
    req: ProviderStreamRequest,
    apiKey: string,
    options?: {
      baseUrl?: string;
      accountId?: string;
      customHeaders?: Record<string, string>;
    },
  ): AsyncGenerator<string, void, unknown>;
}

export interface CustomProviderConfig {
  id: string;
  name: string;
  baseUrl: string;
  modelId: string;
  format: "openai";
  apiKeyEncrypted?: string;
  customHeaders?: Record<string, string>;
  enabled: boolean;
  pricing: PricingClassification;
  supportsVision: boolean;
  supportsStreaming: boolean;
  contextWindow?: number;
}

export interface ProviderRuntimeStatus {
  id: ProviderId;
  name: string;
  hasKey: boolean;
  maskedKeys: string[];
  keyCount: number;
  enabled: boolean;
  baseUrl?: string;
  accountId?: string;
  pricingNote: string;
  requiresPaymentDetails: boolean;
  isCustom?: boolean;
  customConfig?: {
    id: string;
    modelId: string;
    format: "openai";
    supportsVision: boolean;
    supportsStreaming: boolean;
    pricing: PricingClassification;
    customHeaders?: Record<string, string>;
  };
  docsUrl?: string;
  cooldownUntil?: number;
  lastError?: string;
}
