import { buildSystemInstruction, getRelevantKnowledge } from "@/lib/knowledge";
import { executeChatStream } from "@/lib/providers/manager";
import type {
  ChatMessageInput,
  ImageAttachmentInput,
} from "@/lib/providers/types";
import { retrieveRelevantChunks } from "@/lib/rag";
import { analyzeQuestion, type RoutingMode } from "@/lib/router/agent-router";
import { formatSearchContext, performWebResearch } from "@/lib/search";

/**
 * Streaming Chat API Route (SSE) — Intelligent Router + Web Research + RAG + Verification
 */
export async function POST(req: Request) {
  try {
    const {
      message,
      model,
      routingMode = "auto",
      voiceMode = false,
      temperature,
      customSystemPrompt,
      messages: conversationHistory,
      autoFallback = true,
      contextWindow = 20,
      images,
      ragContext,
      sessionId,
    } = await req.json();

    if (
      (!message || typeof message !== "string" || !message.trim()) &&
      (!Array.isArray(images) || images.length === 0)
    ) {
      return new Response(
        JSON.stringify({ error: "Message or image attachment is required." }),
        {
          status: 400,
          headers: { "Content-Type": "application/json" },
        },
      );
    }

    const userText = typeof message === "string" ? message.trim() : "";
    if (userText.length > 32_000) {
      return new Response(
        JSON.stringify({ error: "Message exceeds the 32,000 character limit." }),
        { status: 400, headers: { "Content-Type": "application/json" } },
      );
    }

    const attachedImages: ImageAttachmentInput[] | undefined =
      Array.isArray(images) && images.length > 0 ? images : undefined;

    const selectedTemperature =
      typeof temperature === "number" && !Number.isNaN(temperature)
        ? Math.min(2, Math.max(0, temperature))
        : 0.7;
    const maxHistory =
      typeof contextWindow === "number" && contextWindow > 0
        ? Math.min(contextWindow, 50)
        : 20;

    // Fetch relevant knowledge (skip in voiceMode unless explicitly asked) & session document RAG in parallel
    const shouldLoadKnowledge =
      !voiceMode || /\b(knowledge|n8n|mermaid|workflow)\b/i.test(userText);

    const [knowledge, retrievedRag] = await Promise.all([
      shouldLoadKnowledge ? getRelevantKnowledge(userText) : Promise.resolve(""),
      typeof sessionId === "string" && sessionId
        ? retrieveRelevantChunks(sessionId, userText || "summary")
        : Promise.resolve(""),
    ]);

    const hasDocuments = Boolean(
      retrievedRag.trim() ||
        (typeof ragContext === "string" && ragContext.trim()),
    );

    const analysis = analyzeQuestion({
      text: userText,
      hasImages: Boolean(attachedImages?.length),
      hasDocuments,
    });

    // Perform fast live web research (1.8s budget)
    const searchOutcome =
      analysis.needsWebResearch && !hasDocuments && userText
        ? await performWebResearch(userText, 4, voiceMode ? 1800 : 2000)
        : { results: [], provider: "none" };

    const searchContext = formatSearchContext(searchOutcome.results);
    const webSearchUsed = searchOutcome.results.length > 0;

    const combinedRag = [
      typeof ragContext === "string" ? ragContext : "",
      retrievedRag,
    ]
      .filter(Boolean)
      .join("\n\n");

    const formattingGuidance = voiceMode
      ? "Voice conversation mode: reply in 1-3 clear, natural spoken sentences in English without markdown tables or code blocks unless asked."
      : analysis.formattingGuidance;

    const systemInstruction = buildSystemInstruction({
      knowledge,
      customSystemPrompt,
      ragContext: combinedRag || undefined,
      searchContext: searchContext || undefined,
      formattingGuidance,
    });

    const formattedMessages: ChatMessageInput[] = [];
    if (Array.isArray(conversationHistory)) {
      const recent = conversationHistory.slice(-maxHistory);
      for (const msg of recent) {
        if (
          (msg.role === "user" || msg.role === "assistant") &&
          typeof msg.content === "string" &&
          msg.content.trim()
        ) {
          if (formattedMessages.length === 0 && msg.role !== "user") {
            continue;
          }
          formattedMessages.push({
            role: msg.role,
            content: msg.content,
            images: Array.isArray(msg.images) ? msg.images : undefined,
          });
        }
      }
    }

    const lastMsg = formattedMessages[formattedMessages.length - 1];
    if (!lastMsg || lastMsg.role !== "user" || lastMsg.content !== userText) {
      formattedMessages.push({
        role: "user",
        content: userText || "Please analyze the attached image(s).",
        images: attachedImages,
      });
    } else if (attachedImages && !lastMsg.images?.length) {
      lastMsg.images = attachedImages;
    }

    const validMode: RoutingMode =
      routingMode === "manual" || routingMode === "preferred"
        ? routingMode
        : "auto";

    const encoder = new TextEncoder();

    const readable = new ReadableStream({
      async start(controller) {
        try {
          const result = await executeChatStream({
            requestedModel: typeof model === "string" ? model : undefined,
            routingMode: validMode,
            analysis,
            webSearchUsed,
            hasDocuments,
            messages: formattedMessages,
            systemInstruction,
            temperature: selectedTemperature,
            maxTokens: voiceMode ? 450 : 2048,
            autoFallback: validMode === "manual" ? false : Boolean(autoFallback),
            voiceMode: Boolean(voiceMode),
            signal: req.signal,
            onMeta: (meta) => {
              if (!req.signal.aborted) {
                controller.enqueue(
                  encoder.encode(
                    `data: ${JSON.stringify({ type: "meta", meta })}\n\n`,
                  ),
                );
              }
            },
            onToken: (token) => {
              if (!req.signal.aborted) {
                controller.enqueue(
                  encoder.encode(
                    `data: ${JSON.stringify({ content: token })}\n\n`,
                  ),
                );
              }
            },
          });

          if (!req.signal.aborted) {
            controller.enqueue(
              encoder.encode(
                `data: ${JSON.stringify({
                  type: "metrics",
                  firstTokenMs: result.firstTokenMs,
                  totalMs: result.totalMs,
                  tokensPerSecond: result.tokensPerSecond,
                  verification: result.verification,
                  sources: searchOutcome.results,
                })}\n\n`,
              ),
            );
            controller.enqueue(encoder.encode("data: [DONE]\n\n"));
          }
          controller.close();
        } catch (err) {
          if (req.signal.aborted) {
            controller.close();
            return;
          }
          const msg =
            err instanceof Error && err.message
              ? err.message
              : "Failed to generate a response.";
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ error: msg })}\n\n`),
          );
          controller.enqueue(encoder.encode("data: [DONE]\n\n"));
          controller.close();
        }
      },
    });

    return new Response(readable, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  } catch (error) {
    const msg =
      error instanceof Error && error.message
        ? error.message
        : "Invalid chat request.";
    return new Response(JSON.stringify({ error: msg }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }
}
