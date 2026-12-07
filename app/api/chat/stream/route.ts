import { promises as fs } from "fs";
import path from "path";
import type { Content } from "@google/genai";
import {
  DEFAULT_GEMINI_MODEL,
  getGeminiClient,
  mapGeminiError,
} from "@/lib/gemini";

/**
 * Streaming Chat API Route
 *
 * This endpoint handles chat messages with streaming responses:
 * 1. Reading knowledge from content folder
 * 2. Sending the context + user message to Google Gemini API
 * 3. Streaming the AI-generated response as SSE chunks
 */

async function getKnowledge(): Promise<string> {
  try {
    const contentDir = path.join(process.cwd(), "content");
    const files = await fs.readdir(contentDir);

    let knowledge = "";

    for (const file of files) {
      if (file.endsWith(".md") || file.endsWith(".txt")) {
        const filePath = path.join(contentDir, file);
        const content = await fs.readFile(filePath, "utf-8");
        knowledge += `\n--- ${file} ---\n${content}\n`;
      }
    }

    return knowledge || "No knowledge files found.";
  } catch (error) {
    console.error("Error reading knowledge files:", error);
    return "Knowledge base unavailable.";
  }
}

export async function POST(req: Request) {
  try {
    const {
      message,
      model,
      temperature,
      customSystemPrompt,
      messages: conversationHistory,
    } = await req.json();

    if (!message || typeof message !== "string") {
      return new Response(JSON.stringify({ error: "Message is required" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const ai = getGeminiClient();
    if (!ai) {
      console.error("GEMINI_API_KEY not configured");
      return new Response(
        JSON.stringify({
          error:
            "Gemini API key is not configured. Please set GEMINI_API_KEY in .env.local.",
        }),
        {
          status: 500,
          headers: { "Content-Type": "application/json" },
        },
      );
    }

    const selectedModel =
      typeof model === "string" && model.trim()
        ? model.trim()
        : DEFAULT_GEMINI_MODEL;

    const selectedTemperature =
      typeof temperature === "number" ? temperature : 0.7;

    const knowledge = await getKnowledge();

    const customPromptSection =
      customSystemPrompt && customSystemPrompt.trim()
        ? `\n\nADDITIONAL INSTRUCTIONS FROM USER:\n${customSystemPrompt.trim()}`
        : "";

    const systemInstruction = `You are a helpful and knowledgeable AI assistant. Your responses should be based on the following knowledge base. Be concise, friendly, and accurate.

KNOWLEDGE BASE:
${knowledge}

INSTRUCTIONS:
- Prioritize the knowledge base above when the user's question relates to those topics
- For questions outside the knowledge base, answer helpfully and accurately using your general knowledge
- Be concise and clear (aim for 2-4 sentences unless more detail is needed)
- Be friendly and professional in tone
- Format responses nicely with markdown when helpful
- You have access to the conversation history - use it to maintain context${customPromptSection}`;

    // Build Gemini contents array with conversation history (limit to last 20 messages)
    const contents: Content[] = [];

    if (conversationHistory && Array.isArray(conversationHistory)) {
      const recentHistory = conversationHistory.slice(-20);
      for (const msg of recentHistory) {
        if (
          (msg.role === "user" || msg.role === "assistant") &&
          typeof msg.content === "string" &&
          msg.content.trim()
        ) {
          const geminiRole = msg.role === "assistant" ? "model" : "user";
          // Ensure conversation starts with a user turn (skip leading welcome message)
          if (contents.length === 0 && geminiRole !== "user") {
            continue;
          }
          contents.push({
            role: geminiRole,
            parts: [{ text: msg.content }],
          });
        }
      }
    }

    // Add current message if not already the last user turn in history
    const lastContent = contents[contents.length - 1];
    const lastText = lastContent?.parts?.[0]?.text;
    if (
      !lastContent ||
      lastContent.role !== "user" ||
      lastText !== message
    ) {
      contents.push({
        role: "user",
        parts: [{ text: message }],
      });
    }

    let responseStream: Awaited<
      ReturnType<typeof ai.models.generateContentStream>
    >;
    try {
      responseStream = await ai.models.generateContentStream({
        model: selectedModel,
        contents,
        config: {
          systemInstruction,
          temperature: selectedTemperature,
          maxOutputTokens: 4096,
        },
      });
    } catch (error) {
      const mapped = mapGeminiError(error);
      console.error("Gemini API error:", mapped.status, mapped.message);
      return new Response(JSON.stringify({ error: mapped.message }), {
        status: mapped.status,
        headers: { "Content-Type": "application/json" },
      });
    }

    const encoder = new TextEncoder();

    const readable = new ReadableStream({
      async start(controller) {
        let hasText = false;
        try {
          for await (const chunk of responseStream) {
            const text = chunk.text;
            if (text) {
              hasText = true;
              controller.enqueue(
                encoder.encode(`data: ${JSON.stringify({ content: text })}\n\n`),
              );
            }
          }

          if (!hasText) {
            controller.enqueue(
              encoder.encode(
                `data: ${JSON.stringify({
                  error:
                    "Gemini returned an empty response. Please try rephrasing your question.",
                })}\n\n`,
              ),
            );
          }

          controller.enqueue(encoder.encode("data: [DONE]\n\n"));
          controller.close();
        } catch (streamError) {
          const mapped = mapGeminiError(streamError);
          console.error("Gemini streaming error:", mapped.message);
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({
                error:
                  hasText
                    ? `Response stream interrupted: ${mapped.message}`
                    : mapped.message,
              })}\n\n`,
            ),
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
    const mapped = mapGeminiError(error);
    console.error("Chat API error:", error);
    return new Response(JSON.stringify({ error: mapped.message }), {
      status: mapped.status,
      headers: { "Content-Type": "application/json" },
    });
  }
}
