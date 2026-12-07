import crypto from "crypto";
import { promises as fs } from "fs";
import path from "path";
import type {
  BuiltinProviderId,
  CustomProviderConfig,
  ProviderId,
  ProviderRuntimeStatus,
} from "./types";

const CONFIG_FILE = path.join(process.cwd(), ".aven-config.json");
const SECRET_FILE = path.join(process.cwd(), ".aven-secret");

interface StoredProviderSettings {
  enabled?: boolean;
  apiKeysEncrypted?: string[];
  baseUrl?: string;
  accountId?: string;
}

interface StoredConfig {
  freeMode: boolean;
  providers: Partial<Record<BuiltinProviderId, StoredProviderSettings>>;
  customProviders: CustomProviderConfig[];
}

const DEFAULT_STORED_CONFIG: StoredConfig = {
  freeMode: true,
  providers: {},
  customProviders: [],
};

export interface ProviderMeta {
  id: BuiltinProviderId;
  name: string;
  envKey: string;
  defaultBaseUrl?: string;
  pricingNote: string;
  requiresPaymentDetails: boolean;
  docsUrl: string;
}

export const BUILTIN_PROVIDERS: ProviderMeta[] = [
  {
    id: "gemini",
    name: "Google Gemini",
    envKey: "GEMINI_API_KEY",
    pricingNote: "Free tier (rate-limited; no card required)",
    requiresPaymentDetails: false,
    docsUrl: "https://aistudio.google.com/apikey",
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    envKey: "OPENROUTER_API_KEY",
    defaultBaseUrl: "https://openrouter.ai/api/v1",
    pricingNote: "Free :free models ($0/token); paid models blocked in Free Mode",
    requiresPaymentDetails: false,
    docsUrl: "https://openrouter.ai/docs",
  },
  {
    id: "groq",
    name: "Groq",
    envKey: "GROQ_API_KEY",
    defaultBaseUrl: "https://api.groq.com/openai/v1",
    pricingNote: "Free tier (fast inference, daily/RPM limits)",
    requiresPaymentDetails: false,
    docsUrl: "https://console.groq.com/docs",
  },
  {
    id: "mistral",
    name: "Mistral AI",
    envKey: "MISTRAL_API_KEY",
    defaultBaseUrl: "https://api.mistral.ai/v1",
    pricingNote: "Free experiment tier (rate-limited)",
    requiresPaymentDetails: false,
    docsUrl: "https://docs.mistral.ai/",
  },
  {
    id: "nvidia",
    name: "NVIDIA NIM",
    envKey: "NVIDIA_API_KEY",
    defaultBaseUrl: "https://integrate.api.nvidia.com/v1",
    pricingNote: "Free trial credits / free hosted developer tier",
    requiresPaymentDetails: false,
    docsUrl: "https://docs.api.nvidia.com/",
  },
  {
    id: "mimo",
    name: "Xiaomi MiMo",
    envKey: "MIMO_API_KEY",
    defaultBaseUrl: "https://api.xiaomimimo.com/v1",
    pricingNote: "Free / token-plan tier (configurable base URL)",
    requiresPaymentDetails: false,
    docsUrl: "https://mimo.mi.com/docs/",
  },
  {
    id: "cloudflare",
    name: "Cloudflare Workers AI",
    envKey: "CLOUDFLARE_API_TOKEN",
    pricingNote: "Free daily Neurons allocation (requires Account ID)",
    requiresPaymentDetails: false,
    docsUrl: "https://developers.cloudflare.com/workers-ai/",
  },
  {
    id: "xai",
    name: "xAI Grok (Optional)",
    envKey: "XAI_API_KEY",
    defaultBaseUrl: "https://api.xai.com/v1",
    pricingNote: "Paid / promotional credits (requires billing or promo credit)",
    requiresPaymentDetails: true,
    docsUrl: "https://docs.x.ai/",
  },
];

let cachedSecret: Buffer | null = null;
let cachedConfig: StoredConfig | null = null;

async function getEncryptionSecret(): Promise<Buffer> {
  if (cachedSecret) return cachedSecret;
  const envSecret = process.env.AVEN_CONFIG_SECRET?.trim();
  if (envSecret) {
    cachedSecret = crypto.createHash("sha256").update(envSecret).digest();
    return cachedSecret;
  }

  try {
    const existing = await fs.readFile(SECRET_FILE, "utf-8");
    cachedSecret = Buffer.from(existing.trim(), "hex");
    if (cachedSecret.length === 32) return cachedSecret;
  } catch {
    // Generate new local secret
  }

  const generated = crypto.randomBytes(32);
  try {
    await fs.writeFile(SECRET_FILE, generated.toString("hex"), {
      encoding: "utf-8",
      mode: 0o600,
    });
  } catch (err) {
    console.error("Unable to persist .aven-secret:", err);
  }
  cachedSecret = generated;
  return cachedSecret;
}

export async function encryptSecret(plaintext: string): Promise<string> {
  const key = await getEncryptionSecret();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

export async function decryptSecret(payload: string): Promise<string | null> {
  try {
    const parts = payload.split(":");
    if (parts.length !== 3) return null;
    const [ivHex, tagHex, dataHex] = parts;
    const key = await getEncryptionSecret();
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      key,
      Buffer.from(ivHex, "hex"),
    );
    decipher.setAuthTag(Buffer.from(tagHex, "hex"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, "hex")),
      decipher.final(),
    ]);
    return decrypted.toString("utf8");
  } catch {
    return null;
  }
}

export function maskApiKey(key: string): string {
  const trimmed = key.trim();
  if (!trimmed) return "";
  if (trimmed.length <= 8) {
    return `${trimmed.slice(0, 2)}••••${trimmed.slice(-2)}`;
  }
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

export async function loadStoredConfig(): Promise<StoredConfig> {
  if (cachedConfig) return cachedConfig;
  try {
    const raw = await fs.readFile(CONFIG_FILE, "utf-8");
    const parsed = JSON.parse(raw) as Partial<StoredConfig>;
    cachedConfig = {
      freeMode: typeof parsed.freeMode === "boolean" ? parsed.freeMode : true,
      providers: parsed.providers || {},
      customProviders: Array.isArray(parsed.customProviders)
        ? parsed.customProviders
        : [],
    };
    return cachedConfig;
  } catch {
    cachedConfig = structuredClone(DEFAULT_STORED_CONFIG);
    return cachedConfig;
  }
}

async function saveStoredConfig(config: StoredConfig): Promise<void> {
  cachedConfig = config;
  await fs.writeFile(CONFIG_FILE, JSON.stringify(config, null, 2), {
    encoding: "utf-8",
    mode: 0o600,
  });
}

function parseEnvKeys(raw?: string): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((k) => k.trim())
    .filter((k) => k.length > 0 && !k.startsWith("your_"));
}

/**
 * Resolve decrypted API keys for a provider (stored keys take precedence or combine with env keys).
 */
export async function getProviderKeys(providerId: ProviderId): Promise<string[]> {
  const config = await loadStoredConfig();

  if (providerId.startsWith("custom:")) {
    const customId = providerId.slice("custom:".length);
    if (customId === "env-custom") {
      return parseEnvKeys(process.env.CUSTOM_API_KEY);
    }
    const found = config.customProviders.find((c) => c.id === customId);
    if (found?.apiKeyEncrypted) {
      const dec = await decryptSecret(found.apiKeyEncrypted);
      return dec ? parseEnvKeys(dec) : [];
    }
    return [];
  }

  const builtinId = providerId as BuiltinProviderId;
  const meta = BUILTIN_PROVIDERS.find((p) => p.id === builtinId);
  const stored = config.providers[builtinId];

  const keys: string[] = [];
  if (stored?.apiKeysEncrypted?.length) {
    for (const enc of stored.apiKeysEncrypted) {
      const dec = await decryptSecret(enc);
      if (dec) {
        keys.push(...parseEnvKeys(dec));
      }
    }
  }

  if (keys.length === 0 && meta) {
    keys.push(...parseEnvKeys(process.env[meta.envKey]));
  }

  return Array.from(new Set(keys));
}

export async function getProviderBaseUrl(
  providerId: ProviderId,
): Promise<string | undefined> {
  const config = await loadStoredConfig();
  if (providerId.startsWith("custom:")) {
    const customId = providerId.slice("custom:".length);
    if (customId === "env-custom") {
      return process.env.CUSTOM_API_BASE_URL?.trim() || undefined;
    }
    return config.customProviders.find((c) => c.id === customId)?.baseUrl;
  }

  const builtinId = providerId as BuiltinProviderId;
  const stored = config.providers[builtinId];
  if (stored?.baseUrl?.trim()) return stored.baseUrl.trim();
  if (builtinId === "mimo" && process.env.MIMO_API_BASE_URL?.trim()) {
    return process.env.MIMO_API_BASE_URL.trim();
  }
  if (builtinId === "cloudflare") {
    const accountId =
      stored?.accountId?.trim() || process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
    if (accountId) {
      return `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/v1`;
    }
    return undefined;
  }
  return BUILTIN_PROVIDERS.find((p) => p.id === builtinId)?.defaultBaseUrl;
}

export async function getCloudflareAccountId(): Promise<string | undefined> {
  const config = await loadStoredConfig();
  return (
    config.providers.cloudflare?.accountId?.trim() ||
    process.env.CLOUDFLARE_ACCOUNT_ID?.trim() ||
    undefined
  );
}

export async function isProviderEnabled(providerId: ProviderId): Promise<boolean> {
  const config = await loadStoredConfig();
  if (providerId.startsWith("custom:")) {
    const customId = providerId.slice("custom:".length);
    if (customId === "env-custom") {
      return Boolean(
        process.env.CUSTOM_API_KEY?.trim() &&
          process.env.CUSTOM_API_BASE_URL?.trim() &&
          process.env.CUSTOM_API_MODEL?.trim(),
      );
    }
    const custom = config.customProviders.find((c) => c.id === customId);
    return Boolean(custom?.enabled);
  }

  const builtinId = providerId as BuiltinProviderId;
  const stored = config.providers[builtinId];
  if (typeof stored?.enabled === "boolean") {
    return stored.enabled;
  }
  // Enabled by default if a key is configured
  const keys = await getProviderKeys(providerId);
  if (builtinId === "cloudflare") {
    const acct = await getCloudflareAccountId();
    return keys.length > 0 && Boolean(acct);
  }
  return keys.length > 0;
}

export async function getFreeMode(): Promise<boolean> {
  const config = await loadStoredConfig();
  return config.freeMode;
}

export async function setFreeMode(freeMode: boolean): Promise<void> {
  const config = await loadStoredConfig();
  config.freeMode = freeMode;
  await saveStoredConfig(config);
}

export async function updateBuiltinProvider(
  providerId: BuiltinProviderId,
  update: {
    enabled?: boolean;
    apiKeys?: string[]; // plaintext keys from authenticated settings POST; empty string clears
    baseUrl?: string;
    accountId?: string;
  },
): Promise<void> {
  const config = await loadStoredConfig();
  const current = config.providers[providerId] || {};

  if (typeof update.enabled === "boolean") {
    current.enabled = update.enabled;
  }
  if (typeof update.baseUrl === "string") {
    current.baseUrl = update.baseUrl.trim() || undefined;
  }
  if (typeof update.accountId === "string") {
    current.accountId = update.accountId.trim() || undefined;
  }
  if (Array.isArray(update.apiKeys)) {
    const cleanKeys = update.apiKeys.map((k) => k.trim()).filter(Boolean);
    if (cleanKeys.length > 0) {
      current.apiKeysEncrypted = await Promise.all(
        cleanKeys.map((k) => encryptSecret(k)),
      );
      if (typeof update.enabled !== "boolean") {
        current.enabled = true;
      }
    } else {
      delete current.apiKeysEncrypted;
    }
  }

  config.providers[providerId] = current;
  await saveStoredConfig(config);
}

export async function getCustomProviders(): Promise<CustomProviderConfig[]> {
  const config = await loadStoredConfig();
  const list = [...config.customProviders];

  if (
    process.env.CUSTOM_API_KEY?.trim() &&
    process.env.CUSTOM_API_BASE_URL?.trim() &&
    process.env.CUSTOM_API_MODEL?.trim()
  ) {
    list.unshift({
      id: "env-custom",
      name: "Custom Provider (.env)",
      baseUrl: process.env.CUSTOM_API_BASE_URL.trim(),
      modelId: process.env.CUSTOM_API_MODEL.trim(),
      format: "openai",
      enabled: true,
      pricing: "free-tier",
      supportsVision: false,
      supportsStreaming: true,
    });
  }

  return list;
}

export async function upsertCustomProvider(input: {
  id?: string;
  name: string;
  baseUrl: string;
  modelId: string;
  apiKey?: string;
  customHeaders?: Record<string, string>;
  enabled?: boolean;
  pricing?: CustomProviderConfig["pricing"];
  supportsVision?: boolean;
  supportsStreaming?: boolean;
  contextWindow?: number;
}): Promise<CustomProviderConfig> {
  const config = await loadStoredConfig();
  const id =
    input.id && input.id !== "env-custom"
      ? input.id
      : `cp-${Date.now().toString(36)}`;

  const existingIndex = config.customProviders.findIndex((c) => c.id === id);
  const existing = existingIndex >= 0 ? config.customProviders[existingIndex] : null;

  const apiKeyEncrypted = input.apiKey?.trim()
    ? await encryptSecret(input.apiKey.trim())
    : existing?.apiKeyEncrypted;

  const next: CustomProviderConfig = {
    id,
    name: input.name.trim(),
    baseUrl: input.baseUrl.trim().replace(/\/+$/, ""),
    modelId: input.modelId.trim(),
    format: "openai",
    apiKeyEncrypted,
    customHeaders: input.customHeaders ?? existing?.customHeaders,
    enabled: input.enabled ?? existing?.enabled ?? true,
    pricing: input.pricing ?? existing?.pricing ?? "free-tier",
    supportsVision: input.supportsVision ?? existing?.supportsVision ?? false,
    supportsStreaming:
      input.supportsStreaming ?? existing?.supportsStreaming ?? true,
    contextWindow: input.contextWindow ?? existing?.contextWindow ?? 128000,
  };

  if (existingIndex >= 0) {
    config.customProviders[existingIndex] = next;
  } else {
    config.customProviders.push(next);
  }

  await saveStoredConfig(config);
  return next;
}

export async function deleteCustomProvider(customId: string): Promise<boolean> {
  const config = await loadStoredConfig();
  const before = config.customProviders.length;
  config.customProviders = config.customProviders.filter((c) => c.id !== customId);
  if (config.customProviders.length === before) return false;
  await saveStoredConfig(config);
  return true;
}

/**
 * Return safe, masked provider statuses for the frontend UI (no raw secrets).
 */
export async function getAllProviderStatuses(
  cooldowns?: Map<ProviderId, { until: number; reason: string }>,
): Promise<ProviderRuntimeStatus[]> {
  const statuses: ProviderRuntimeStatus[] = [];

  for (const meta of BUILTIN_PROVIDERS) {
    const keys = await getProviderKeys(meta.id);
    const enabled = await isProviderEnabled(meta.id);
    const baseUrl = await getProviderBaseUrl(meta.id);
    const accountId =
      meta.id === "cloudflare" ? await getCloudflareAccountId() : undefined;
    const cd = cooldowns?.get(meta.id);

    statuses.push({
      id: meta.id,
      name: meta.name,
      hasKey: keys.length > 0 && (meta.id !== "cloudflare" || Boolean(accountId)),
      maskedKeys: keys.map(maskApiKey),
      keyCount: keys.length,
      enabled,
      baseUrl,
      accountId,
      pricingNote: meta.pricingNote,
      requiresPaymentDetails: meta.requiresPaymentDetails,
      docsUrl: meta.docsUrl,
      cooldownUntil: cd && cd.until > Date.now() ? cd.until : undefined,
      lastError: cd && cd.until > Date.now() ? cd.reason : undefined,
    });
  }

  const customs = await getCustomProviders();
  for (const cp of customs) {
    const pid: ProviderId = `custom:${cp.id}`;
    const keys = await getProviderKeys(pid);
    const cd = cooldowns?.get(pid);
    statuses.push({
      id: pid,
      name: cp.name,
      hasKey: keys.length > 0,
      maskedKeys: keys.map(maskApiKey),
      keyCount: keys.length,
      enabled: cp.enabled,
      baseUrl: cp.baseUrl,
      pricingNote:
        cp.pricing === "paid"
          ? "Custom provider (marked paid)"
          : "Custom OpenAI-compatible provider",
      requiresPaymentDetails: cp.pricing === "paid",
      isCustom: true,
      customConfig: {
        id: cp.id,
        modelId: cp.modelId,
        format: cp.format,
        supportsVision: cp.supportsVision,
        supportsStreaming: cp.supportsStreaming,
        pricing: cp.pricing,
        customHeaders: cp.customHeaders,
      },
      cooldownUntil: cd && cd.until > Date.now() ? cd.until : undefined,
      lastError: cd && cd.until > Date.now() ? cd.reason : undefined,
    });
  }

  return statuses;
}
