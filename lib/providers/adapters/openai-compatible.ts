import type {
  MappedProviderError,
  ProviderAdapter,
  ProviderId,
  ProviderStreamRequest,
} from "../types";

export function parseRetryAfterMs(headerVal: string | null): number | undefined {
  if (!headerVal) return undefined;
  const seconds = Number(headerVal);
  if (!Number.isNaN(seconds) && seconds >= 0) {
    return Math.min(seconds * 1000, 120_000);
  }
  const dateMs = Date.parse(headerVal);
  if (!Number.isNaN(dateMs)) {
    return Math.max(0, Math.min(dateMs - Date.now(), 120_000));
  }
  return undefined;
}

export function sanitizeErrorText(text: string): string {
  return text
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]")
    .replace(/([?&]key=)[^&\s]+/gi, "$1[REDACTED]")
    .replace(/\b(sk-or-v1-|gsk_|nvapi-|mstrl_|tvly-)[A-Za-z0-9._-]+/g, "[REDACTED]");
}

export function mapHttpProviderError(
  providerName: string,
  status: number,
  rawBody: string,
  retryAfterMs?: number,
): MappedProviderError {
  const lower = rawBody.toLowerCase();

  if (status === 401 || status === 403) {
    return {
      status,
      message: `Authentication failed for ${providerName} (${status}). Please verify your API key in Settings or .env.local.`,
      retryable: false,
    };
  }

  if (status === 402) {
    return {
      status: 402,
      message: `${providerName} requires an active billing plan or credits (402).`,
      retryable: true,
      retryAfterMs: 3600_000,
    };
  }

  if (status === 429) {
    return {
      status: 429,
      message: `${providerName} rate limit exceeded (429).`,
      retryable: true,
      retryAfterMs: retryAfterMs ?? 15_000,
    };
  }

  if (status === 404) {
    return {
      status: 404,
      message: `Model or endpoint unavailable on ${providerName} (404).`,
      retryable: true,
    };
  }

  if (status === 400 || status === 422) {
    let hint = "";
    if (lower.includes("vision") || lower.includes("image")) {
      hint = " This model may not support image inputs.";
    } else if (lower.includes("context") || lower.includes("token")) {
      hint = " The conversation or document context may exceed the model limit.";
    }
    return {
      status: 400,
      message: `${providerName} rejected the request (${status}).${hint}`,
      retryable: false,
    };
  }

  if (status === 503 || status === 502 || status === 500 || status === 504) {
    return {
      status,
      message: `${providerName} is temporarily unavailable (${status}).`,
      retryable: true,
    };
  }

  return {
    status: status >= 400 ? status : 500,
    message: `${providerName} returned an unexpected error (${status}).`,
    retryable: status >= 500,
  };
}

export class OpenAICompatibleAdapter implements ProviderAdapter {
  readonly id: ProviderId;
  readonly name: string;
  private readonly defaultBaseUrl: string;
  private readonly defaultHeaders: Record<string, string>;

  constructor(options: {
    id: ProviderId;
    name: string;
    defaultBaseUrl?: string;
    defaultHeaders?: Record<string, string>;
  }) {
    this.id = options.id;
    this.name = options.name;
    this.defaultBaseUrl = options.defaultBaseUrl || "";
    this.defaultHeaders = options.defaultHeaders || {};
  }

  async *streamChat(
    req: ProviderStreamRequest,
    apiKey: string,
    options?: {
      baseUrl?: string;
      accountId?: string;
      customHeaders?: Record<string, string>;
    },
  ): AsyncGenerator<string, void, unknown> {
    const baseUrl = (options?.baseUrl || this.defaultBaseUrl).replace(/\/+$/, "");
    if (!baseUrl) {
      const err = new Error(
        `Base URL is not configured for ${this.name}.`,
      ) as Error & { status?: number; retryable?: boolean };
      err.status = 400;
      err.retryable = false;
      throw err;
    }

    const endpoint = baseUrl.endsWith("/chat/completions")
      ? baseUrl
      : `${baseUrl}/chat/completions`;

    const apiMessages: Array<{
      role: "system" | "user" | "assistant";
      content:
        | string
        | Array<
            | { type: "text"; text: string }
            | { type: "image_url"; image_url: { url: string } }
          >;
    }> = [];

    if (req.systemInstruction.trim()) {
      apiMessages.push({
        role: "system",
        content: req.systemInstruction,
      });
    }

    for (const msg of req.messages) {
      if (msg.role === "system") continue;
      if (msg.role === "user" && msg.images && msg.images.length > 0) {
        const parts: Array<
          | { type: "text"; text: string }
          | { type: "image_url"; image_url: { url: string } }
        > = [];
        if (msg.content.trim()) {
          parts.push({ type: "text", text: msg.content });
        }
        for (const img of msg.images) {
          parts.push({
            type: "image_url",
            image_url: { url: img.dataUrl },
          });
        }
        apiMessages.push({ role: "user", content: parts });
      } else {
        apiMessages.push({
          role: msg.role,
          content: msg.content,
        });
      }
    }

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
      ...this.defaultHeaders,
      ...(options?.customHeaders || {}),
    };

    const timeoutController = new AbortController();
    const timeoutId = setTimeout(() => timeoutController.abort(), 7_500);
    const onParentAbort = () => timeoutController.abort();
    req.signal?.addEventListener("abort", onParentAbort, { once: true });

    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: req.modelId,
          messages: apiMessages,
          temperature: req.temperature,
          max_tokens: req.maxTokens ?? 4096,
          stream: true,
        }),
        signal: timeoutController.signal,
      });
    } catch (error) {
      clearTimeout(timeoutId);
      req.signal?.removeEventListener("abort", onParentAbort);
      if (req.signal?.aborted) return;

      const isTimeout =
        error instanceof Error && error.name === "AbortError";
      const err = new Error(
        isTimeout
          ? `Request to ${this.name} timed out.`
          : `Network error connecting to ${this.name}.`,
      ) as Error & { status?: number; retryable?: boolean };
      err.status = isTimeout ? 504 : 503;
      err.retryable = true;
      throw err;
    }

    if (!response.ok) {
      clearTimeout(timeoutId);
      req.signal?.removeEventListener("abort", onParentAbort);
      const rawBody = await response.text().catch(() => "");
      const retryAfterMs = parseRetryAfterMs(
        response.headers.get("retry-after"),
      );
      const mapped = mapHttpProviderError(
        this.name,
        response.status,
        rawBody,
        retryAfterMs,
      );
      const err = new Error(mapped.message) as Error & {
        status?: number;
        retryable?: boolean;
        retryAfterMs?: number;
      };
      err.status = mapped.status;
      err.retryable = mapped.retryable;
      err.retryAfterMs = mapped.retryAfterMs;
      throw err;
    }

    const contentType = response.headers.get("content-type") || "";
    // Fallback if provider returned non-streaming JSON despite stream: true
    if (contentType.includes("application/json")) {
      clearTimeout(timeoutId);
      req.signal?.removeEventListener("abort", onParentAbort);
      const data = await response.json().catch(() => null);
      const content = data?.choices?.[0]?.message?.content;
      if (typeof content === "string" && content) {
        yield content;
      }
      return;
    }

    const reader = response.body?.getReader();
    if (!reader) {
      clearTimeout(timeoutId);
      req.signal?.removeEventListener("abort", onParentAbort);
      const err = new Error(
        `${this.name} returned an empty response stream.`,
      ) as Error & { status?: number; retryable?: boolean };
      err.status = 502;
      err.retryable = true;
      throw err;
    }

    const decoder = new TextDecoder();
    let buffer = "";

    try {
      while (true) {
        if (req.signal?.aborted) break;
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith(":")) continue;
          if (!trimmed.startsWith("data:")) continue;
          const payload = trimmed.slice(5).trim();
          if (payload === "[DONE]") return;

          try {
            const parsed = JSON.parse(payload);
            if (parsed?.error) {
              const msg =
                typeof parsed.error?.message === "string"
                  ? parsed.error.message
                  : `${this.name} stream error.`;
              const err = new Error(msg) as Error & {
                status?: number;
                retryable?: boolean;
              };
              err.status = 502;
              err.retryable = true;
              throw err;
            }
            const delta = parsed?.choices?.[0]?.delta?.content;
            if (typeof delta === "string" && delta.length > 0) {
              yield delta;
            }
          } catch (e) {
            if (e instanceof Error && e.message.includes("stream error")) {
              throw e;
            }
            // Ignore malformed partial SSE chunk
          }
        }
      }
    } finally {
      clearTimeout(timeoutId);
      req.signal?.removeEventListener("abort", onParentAbort);
      reader.releaseLock();
    }
  }
}
