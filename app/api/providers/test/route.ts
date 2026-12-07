import { NextResponse } from "next/server";
import { getGeminiClient, mapGeminiError } from "@/lib/gemini";
import {
  getCustomProviders,
  getProviderBaseUrl,
  getProviderKeys,
} from "@/lib/providers/config";
import { getCooldownsMap } from "@/lib/providers/manager";
import type { ProviderId } from "@/lib/providers/types";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const providerId = body.providerId as ProviderId | undefined;
    if (!providerId) {
      return NextResponse.json(
        { error: "providerId is required." },
        { status: 400 },
      );
    }

    const keys = await getProviderKeys(providerId);
    const apiKey =
      typeof body.apiKey === "string" && body.apiKey.trim()
        ? body.apiKey.trim()
        : keys[0];

    if (!apiKey) {
      return NextResponse.json(
        { ok: false, message: "No API key configured for this provider." },
        { status: 400 },
      );
    }

    const start = Date.now();

    if (providerId === "gemini") {
      try {
        const ai = getGeminiClient(apiKey);
        if (!ai) {
          return NextResponse.json(
            { ok: false, message: "Invalid Gemini API key." },
            { status: 400 },
          );
        }
        const response = await ai.models.generateContent({
          model: "gemini-3.5-flash",
          contents: "Reply with OK.",
          config: { maxOutputTokens: 16 },
        });
        getCooldownsMap().delete("gemini");
        return NextResponse.json({
          ok: true,
          latencyMs: Date.now() - start,
          message: `Connected to Google Gemini (${response.text?.trim() || "OK"}).`,
        });
      } catch (err) {
        const mapped = mapGeminiError(err);
        return NextResponse.json(
          { ok: false, message: mapped.message },
          { status: mapped.status },
        );
      }
    }

    const baseUrl =
      (typeof body.baseUrl === "string" && body.baseUrl.trim()) ||
      (await getProviderBaseUrl(providerId));

    if (!baseUrl) {
      return NextResponse.json(
        {
          ok: false,
          message:
            providerId === "cloudflare"
              ? "Cloudflare Account ID and API Token are both required."
              : "Base URL is required for this provider.",
        },
        { status: 400 },
      );
    }

    const cleanBase = baseUrl.replace(/\/+$/, "");
    const customs = await getCustomProviders();
    const custom = providerId.startsWith("custom:")
      ? customs.find((c) => `custom:${c.id}` === providerId)
      : undefined;

    const headers: Record<string, string> = {
      Authorization: `Bearer ${apiKey}`,
      ...(custom?.customHeaders || {}),
    };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);

    try {
      // First try /models endpoint (lightweight, doesn't spend tokens)
      const modelsRes = await fetch(`${cleanBase}/models`, {
        headers,
        signal: controller.signal,
      });

      if (modelsRes.ok) {
        const json = await modelsRes.json().catch(() => null);
        const count = Array.isArray(json?.data) ? json.data.length : undefined;
        getCooldownsMap().delete(providerId);
        return NextResponse.json({
          ok: true,
          latencyMs: Date.now() - start,
          message:
            typeof count === "number"
              ? `Connected! Discovered ${count} models.`
              : "Connection verified successfully.",
        });
      }

      // Some providers (e.g. Cloudflare or custom endpoints) may not expose /models; try a tiny completion if 404/405
      if (modelsRes.status === 404 || modelsRes.status === 405) {
        const testModel =
          (typeof body.modelId === "string" && body.modelId.trim()) ||
          custom?.modelId ||
          (providerId === "mimo"
            ? "mimo-v2-flash"
            : providerId === "cloudflare"
              ? "@cf/meta/llama-3.1-8b-instruct"
              : "gpt-4o-mini");

        const chatRes = await fetch(`${cleanBase}/chat/completions`, {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({
            model: testModel,
            messages: [{ role: "user", content: "Hi" }],
            max_tokens: 5,
          }),
          signal: controller.signal,
        });

        if (chatRes.ok) {
          getCooldownsMap().delete(providerId);
          return NextResponse.json({
            ok: true,
            latencyMs: Date.now() - start,
            message: `Connected! Verified with model ${testModel}.`,
          });
        }

        return NextResponse.json(
          {
            ok: false,
            message: `Connection failed with HTTP ${chatRes.status}. Please verify your API key, base URL, and model ID.`,
          },
          { status: chatRes.status >= 400 ? chatRes.status : 500 },
        );
      }

      return NextResponse.json(
        {
          ok: false,
          message:
            modelsRes.status === 401 || modelsRes.status === 403
              ? "Authentication failed (401/403). Please check your API key."
              : `Connection test failed with HTTP ${modelsRes.status}.`,
        },
        { status: modelsRes.status >= 400 ? modelsRes.status : 500 },
      );
    } finally {
      clearTimeout(timer);
    }
  } catch (error) {
    const isTimeout = error instanceof Error && error.name === "AbortError";
    return NextResponse.json(
      {
        ok: false,
        message: isTimeout
          ? "Connection test timed out after 10 seconds."
          : "Network error during connection test.",
      },
      { status: 503 },
    );
  }
}
