import { NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import {
  DEFAULT_GEMINI_MODEL,
  getGeminiClient,
  mapGeminiError,
} from "@/lib/gemini";

/**
 * Chat API Route
 *
 * This endpoint handles non-streaming chat messages (e.g. prompt enhancement) by:
 * 1. Reading knowledge from content folder
 * 2. Sending the context + user message to Google Gemini API
 * 3. Returning the AI-generated response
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
    const { message, model } = await req.json();

    if (!message || typeof message !== "string") {
      return NextResponse.json(
        { error: "Message is required" },
        { status: 400 },
      );
    }

    const ai = getGeminiClient();
    if (!ai) {
      console.error("GEMINI_API_KEY not configured");
      return NextResponse.json(
        {
          error:
            "Gemini API key is not configured. Please set GEMINI_API_KEY in .env.local.",
        },
        { status: 500 },
      );
    }

    const knowledge = await getKnowledge();

    const systemInstruction = `You are a helpful and knowledgeable AI assistant. Your responses should be based on the following knowledge base. Be concise, friendly, and accurate.

KNOWLEDGE BASE:
${knowledge}

INSTRUCTIONS:
- Prioritize the knowledge base above when the user's question relates to those topics
- For questions outside the knowledge base, answer helpfully and accurately using your general knowledge
- Be concise and clear (aim for 2-4 sentences unless more detail is needed)
- Be friendly and professional in tone
- Format responses nicely with markdown when helpful`;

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
    console.error("Chat API error:", error);
    return NextResponse.json(
      { error: mapped.message },
      { status: mapped.status },
    );
  }
}
