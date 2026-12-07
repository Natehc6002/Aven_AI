import { GoogleGenAI } from "@google/genai";

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash";

export interface MappedGeminiError {
  status: number;
  message: string;
}

/**
 * Create a server-side GoogleGenAI client using GEMINI_API_KEY.
 */
export function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({ apiKey });
}

/**
 * Map Gemini SDK / HTTP / network errors to clear, user-friendly messages.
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
        "Invalid or unauthorized Gemini API key. Please check GEMINI_API_KEY in .env.local.",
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
        "Gemini API quota or rate limit exceeded. Please wait a moment and try again.",
    };
  }

  if (
    statusFromErr === 404 ||
    lower.includes("not_found") ||
    (lower.includes("model") &&
      (lower.includes("not found") || lower.includes("not supported")))
  ) {
    return {
      status: 400,
      message:
        "The selected Gemini model is unsupported or unavailable. Please switch to another Gemini model.",
    };
  }

  if (
    lower.includes("fetch failed") ||
    lower.includes("econnrefused") ||
    lower.includes("enotfound") ||
    lower.includes("etimedout") ||
    lower.includes("network")
  ) {
    return {
      status: 503,
      message:
        "Network error while connecting to Google Gemini API. Please check your internet connection and try again.",
    };
  }

  return {
    status: statusFromErr && statusFromErr >= 400 ? statusFromErr : 500,
    message:
      rawMessage && rawMessage !== "Unknown error"
        ? `Gemini API error: ${rawMessage}`
        : "Failed to generate a response from Gemini.",
  };
}
