import { NextResponse } from "next/server";
import { buildSystemInstruction, getRelevantKnowledge } from "@/lib/knowledge";
import { executeChatStream } from "@/lib/providers/manager";
import { analyzeQuestion, type RoutingMode } from "@/lib/router/agent-router";

/**
 * Non-streaming Chat API Route (e.g. prompt enhancement, accuracy testing)
 */
export async function POST(req: Request) {
  try {
    const {
      message,
      model,
      routingMode = "auto",
      autoFallback = true,
      temperature = 0.7,
    } = await req.json();

    if (!message || typeof message !== "string") {
      return NextResponse.json(
        { error: "Message is required" },
        { status: 400 },
      );
    }

    const knowledge = await getRelevantKnowledge(message);
    const analysis = analyzeQuestion({
      text: message,
      hasImages: false,
      hasDocuments: false,
    });
    const systemInstruction = buildSystemInstruction({
      knowledge,
      formattingGuidance: analysis.formattingGuidance,
    });

    const validMode: RoutingMode =
      routingMode === "manual" || routingMode === "preferred"
        ? routingMode
        : "auto";

    const result = await executeChatStream({
      requestedModel: typeof model === "string" ? model : undefined,
      routingMode: validMode,
      analysis,
      messages: [{ role: "user", content: message }],
      systemInstruction,
      temperature: typeof temperature === "number" ? temperature : 0.7,
      maxTokens: 1024,
      autoFallback: validMode === "manual" ? false : Boolean(autoFallback),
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
      verification: result.verification,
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
