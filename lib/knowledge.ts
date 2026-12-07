import { promises as fs } from "fs";
import path from "path";

interface CachedKnowledge {
  text: string;
  loadedAt: number;
}

const CACHE_TTL_MS = 30_000;
let cachedKnowledge: CachedKnowledge | null = null;

/**
 * Load all .md and .txt files from the `content/` directory with short-lived caching
 * to avoid redundant disk reads on every chat request.
 */
export async function getKnowledge(): Promise<string> {
  const now = Date.now();
  if (cachedKnowledge && now - cachedKnowledge.loadedAt < CACHE_TTL_MS) {
    return cachedKnowledge.text;
  }

  try {
    const contentDir = path.join(process.cwd(), "content");
    const files = await fs.readdir(contentDir);

    let knowledge = "";

    for (const file of files.sort()) {
      if (file.endsWith(".md") || file.endsWith(".txt")) {
        const filePath = path.join(contentDir, file);
        const content = await fs.readFile(filePath, "utf-8");
        knowledge += `\n--- ${file} ---\n${content}\n`;
      }
    }

    const result = knowledge || "No knowledge files found.";
    cachedKnowledge = { text: result, loadedAt: now };
    return result;
  } catch (error) {
    console.error("Error reading knowledge files:", error);
    return "Knowledge base unavailable.";
  }
}

/**
 * Build the system instruction combining accuracy rules, formatting guidance,
 * knowledge base, optional RAG context, optional web research results, and user prompt.
 */
export function buildSystemInstruction(options: {
  knowledge: string;
  customSystemPrompt?: string;
  ragContext?: string;
  searchContext?: string;
  formattingGuidance?: string;
}): string {
  const {
    knowledge,
    customSystemPrompt,
    ragContext,
    searchContext,
    formattingGuidance,
  } = options;

  const customPromptSection =
    customSystemPrompt && customSystemPrompt.trim()
      ? `\n\nADDITIONAL INSTRUCTIONS FROM USER:\n${customSystemPrompt.trim()}`
      : "";

  const ragSection =
    ragContext && ragContext.trim()
      ? `\n\nUPLOADED DOCUMENT CONTEXT (prioritize when answering questions about uploaded files):\n${ragContext.trim()}`
      : "";

  const searchSection =
    searchContext && searchContext.trim()
      ? `\n\nWEB RESEARCH CONTEXT (retrieved live; cite URLs when referencing these facts):\n${searchContext.trim()}`
      : "";

  const formatLine = formattingGuidance
    ? `- Response format: ${formattingGuidance}`
    : "- Be concise, clear, and well-structured";

  return `You are AVEN AI, a highly accurate, fast, and dependable AI assistant.

STRICT ACCURACY & ANTI-HALLUCINATION RULES:
- Understand the exact question and answer all parts directly without inventing facts or adding irrelevant filler.
- Never fabricate sources, URLs, quotes, or calculations.
- Never claim to have searched the internet unless WEB RESEARCH CONTEXT is provided below.
- Never pretend to have accessed a document unless UPLOADED DOCUMENT CONTEXT is provided below.
- If information is unavailable, ambiguous, or cannot be verified, state that honestly and ask a brief clarifying question when helpful.
${formatLine}

KNOWLEDGE BASE:
${knowledge}${ragSection}${searchSection}

ADDITIONAL GUIDELINES:
- Prioritize uploaded document context and web research context over general memory when relevant.
- When citing uploaded documents, include the file name and page/section reference.
- Use conversation history to maintain context.${customPromptSection}`;
}
