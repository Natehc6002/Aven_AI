import type { Content, Part } from "@google/genai";
import { getGeminiClient, mapGeminiError } from "@/lib/gemini";
import type {
  ProviderAdapter,
  ProviderStreamRequest,
} from "../types";

function parseDataUrl(dataUrl: string): { mimeType: string; data: string } | null {
  const match = /^data:([^;]+);base64,(.+)$/.exec(dataUrl);
  if (!match) return null;
  return { mimeType: match[1], data: match[2] };
}

export class GeminiAdapter implements ProviderAdapter {
  readonly id = "gemini" as const;
  readonly name = "Google Gemini";

  async *streamChat(
    req: ProviderStreamRequest,
    apiKey: string,
  ): AsyncGenerator<string, void, unknown> {
    const ai = getGeminiClient(apiKey);
    if (!ai) {
      throw new Error("Gemini API key is not configured.");
    }

    const contents: Content[] = [];
    for (const msg of req.messages) {
      if (msg.role === "system") continue;
      const role = msg.role === "assistant" ? "model" : "user";
      if (contents.length === 0 && role !== "user") continue;

      const parts: Part[] = [];
      if (msg.content.trim()) {
        parts.push({ text: msg.content });
      }
      if (msg.images?.length && role === "user") {
        for (const img of msg.images) {
          const parsed = parseDataUrl(img.dataUrl);
          if (parsed) {
            parts.push({
              inlineData: {
                mimeType: parsed.mimeType,
                data: parsed.data,
              },
            });
          }
        }
      }
      if (parts.length > 0) {
        contents.push({ role, parts });
      }
    }

    try {
      const responseStream = await ai.models.generateContentStream({
        model: req.modelId,
        contents,
        config: {
          systemInstruction: req.systemInstruction,
          temperature: req.temperature,
          maxOutputTokens: req.maxTokens ?? 4096,
          abortSignal: req.signal,
        },
      });

      for await (const chunk of responseStream) {
        if (req.signal?.aborted) break;
        const text = chunk.text;
        if (text) {
          yield text;
        }
      }
    } catch (error) {
      if (req.signal?.aborted) return;
      const mapped = mapGeminiError(error);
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
  }
}
