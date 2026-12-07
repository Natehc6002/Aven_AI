import { NextResponse } from "next/server";
import { buildSystemInstruction, getKnowledge } from "@/lib/knowledge";
import { executeChatStream } from "@/lib/providers/manager";

/**
 * Non-streaming Chat API Route (e.g. prompt enhancement, title generation)
 */
export async function POST(req: Request) {
  try {
    const { message, model, autoFallback = true } = await req.json();

    if (!message || typeof message !== "string") {
      return NextResponse.json(
        { error: "Message is required" },
        { status: 400 },
      );
    }

    const knowledge = await getKnowledge();
    const systemInstruction = buildSystemInstruction({ knowledge });

    const result = await executeChatStream({
      requestedModel: typeof model === "string" ? model : undefined,
      messages: [{ role: "user", content: message }],
      systemInstruction,
      temperature: 0.7,
      maxTokens: 1024,
      autoFallback: Boolean(autoFallback),
      signal: req.signal,
    });

    if (!result.fullText.trim()) {
      return NextResponse.json(
        { error: "Empty response from AI provider" },
        { status: 500 },
      );
    }

    return NextResponse.json({
      response: result.fullText.trim(),
      meta: result.meta,
      metrics: {
        firstTokenMs: result.firstTokenMs,
        totalMs: result.totalMs,
        tokensPerSecond: result.tokensPerSecond,
      },
    });
  } catch (error) {
    const err = error as Error & { status?: number };
    const status = err.status && err.status >= 400 ? err.status : 500;
    return NextResponse.json(
      { error: err.message || "Failed to generate response." },
      { status },
    );
  }
}
