import { GoogleGenAI } from "@google/genai";

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash";

export interface MappedGeminiError {
  status: number;
  message: string;
  retryable: boolean;
  retryAfterMs?: number;
}

/**
 * Create a server-side GoogleGenAI client using GEMINI_API_KEY (or an explicit key).
 */
export function getGeminiClient(overrideApiKey?: string): GoogleGenAI | null {
  const apiKey = (overrideApiKey ?? process.env.GEMINI_API_KEY)?.trim();
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({ apiKey });
}

/**
 * Map Gemini SDK / HTTP / network errors to clear, user-friendly messages
 * and classify whether automatic fallback/retry is appropriate.
 */
export function mapGeminiError(error: unknown): MappedGeminiError {
  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "Unknown error";

  const lower = rawMessage.toLowerCase();
  const statusFromErr =
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    typeof (error as { status?: unknown }).status === "number"
      ? (error as { status: number }).status
      : undefined;

  if (
    statusFromErr === 401 ||
    statusFromErr === 403 ||
    lower.includes("api_key_invalid") ||
    lower.includes("api key not valid") ||
    lower.includes("invalid api key") ||
    lower.includes("permission_denied") ||
    lower.includes("unauthenticated")
  ) {
    return {
      status: 401,
      message:
        "Invalid or unauthorized Gemini API key. Please check GEMINI_API_KEY in your environment or Settings.",
      retryable: false,
    };
  }

  if (
    statusFromErr === 429 ||
    lower.includes("resource_exhausted") ||
    lower.includes("quota") ||
    lower.includes("rate limit") ||
    lower.includes("too many requests")
  ) {
    return {
      status: 429,
      message:
        "Gemini API rate limit or quota exceeded. Please wait a moment or switch to another provider.",
      retryable: true,
    };
  }

  if (
    statusFromErr === 503 ||
    lower.includes("503") ||
    lower.includes("service unavailable") ||
    lower.includes("overloaded") ||
    lower.includes("high demand") ||
    lower.includes("unavailable")
  ) {
    return {
      status: 503,
      message:
        "Google Gemini is temporarily unavailable (503). Please retry or use automatic fallback.",
      retryable: true,
    };
  }

  if (statusFromErr === 502 || lower.includes("bad gateway")) {
    return {
      status: 502,
      message: "Bad gateway from Google Gemini API. Please retry.",
      retryable: true,
    };
  }

  if (
    statusFromErr === 404 ||
    lower.includes("not_found") ||
    (lower.includes("model") &&
      (lower.includes("not found") ||
        lower.includes("not supported") ||
        lower.includes("no longer available")))
  ) {
    return {
      status: 404,
      message:
        "The selected Gemini model is unavailable or deprecated. Please select another model.",
      retryable: true,
    };
  }

  if (
    statusFromErr === 400 ||
    lower.includes("invalid_argument") ||
    lower.includes("bad request")
  ) {
    return {
      status: 400,
      message: "Invalid request sent to Gemini API. Please check your input.",
      retryable: false,
    };
  }

  if (
    lower.includes("timeout") ||
    lower.includes("timed out") ||
    lower.includes("etimedout") ||
    lower.includes("aborted")
  ) {
    return {
      status: 504,
      message: "Request to Google Gemini timed out.",
      retryable: true,
    };
  }

  if (
    lower.includes("fetch failed") ||
    lower.includes("econnrefused") ||
    lower.includes("enotfound") ||
    lower.includes("network")
  ) {
    return {
      status: 503,
      message:
        "Network error while connecting to Google Gemini API. Please check your internet connection.",
      retryable: true,
    };
  }

  const safeMessage = rawMessage
    .replace(/([?&]key=)[^&\s]+/gi, "$1[REDACTED]")
    .replace(/\bAQ\.[A-Za-z0-9._-]+/g, "[REDACTED]");

  return {
    status: statusFromErr && statusFromErr >= 400 ? statusFromErr : 500,
    message:
      safeMessage && safeMessage !== "Unknown error"
        ? `Gemini API error: ${safeMessage}`
        : "Failed to generate a response from Gemini.",
    retryable: statusFromErr ? statusFromErr >= 500 : true,
  };
}
