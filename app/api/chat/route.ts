import { NextResponse } from "next/server";
import {
  DEFAULT_GEMINI_MODEL,
  getGeminiClient,
  mapGeminiError,
} from "@/lib/gemini";
import { buildSystemInstruction, getKnowledge } from "@/lib/knowledge";

/**
 * Chat API Route (non-streaming, e.g. prompt enhancement)
 */
export async function POST(req: Request) {
  try {
    const { message, model } = await req.json();

    if (!message || typeof message !== "string") {
      return NextResponse.json(
        { error: "Message is required" },
        { status: 400 },
      );
    }

    const ai = getGeminiClient();
    if (!ai) {
      return NextResponse.json(
        {
          error:
            "Gemini API key is not configured. Please set GEMINI_API_KEY in .env.local.",
        },
        { status: 500 },
      );
    }

    const knowledge = await getKnowledge();
    const systemInstruction = buildSystemInstruction({ knowledge });

    const selectedModel =
      typeof model === "string" && model.trim()
        ? model.trim()
        : DEFAULT_GEMINI_MODEL;

    const response = await ai.models.generateContent({
      model: selectedModel,
      contents: message,
      config: {
        systemInstruction,
        temperature: 0.7,
        maxOutputTokens: 1024,
      },
    });

    const generatedText = response.text;

    if (!generatedText?.trim()) {
      return NextResponse.json(
        { error: "Empty response from Gemini AI" },
        { status: 500 },
      );
    }

    return NextResponse.json({ response: generatedText.trim() });
  } catch (error) {
    const mapped = mapGeminiError(error);
    console.error("Chat API error:", mapped.status, mapped.message);
    return NextResponse.json(
      { error: mapped.message },
      { status: mapped.status },
    );
  }
}
