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
 * Build the system instruction combining the knowledge base, optional RAG context,
 * and optional user custom system prompt.
 */
export function buildSystemInstruction(options: {
  knowledge: string;
  customSystemPrompt?: string;
  ragContext?: string;
}): string {
  const { knowledge, customSystemPrompt, ragContext } = options;

  const customPromptSection =
    customSystemPrompt && customSystemPrompt.trim()
      ? `\n\nADDITIONAL INSTRUCTIONS FROM USER:\n${customSystemPrompt.trim()}`
      : "";

  const ragSection =
    ragContext && ragContext.trim()
      ? `\n\nUPLOADED DOCUMENT CONTEXT (prioritize when answering questions about uploaded files):\n${ragContext.trim()}`
      : "";

  return `You are AVEN AI, a helpful, fast, and knowledgeable AI assistant. Your responses should be accurate, clear, and well-structured.

KNOWLEDGE BASE:
${knowledge}${ragSection}

INSTRUCTIONS:
- Prioritize the uploaded document context and knowledge base above when the user's question relates to those topics
- When citing uploaded documents, mention the file name and page/section reference when available
- For questions outside the knowledge base, answer helpfully and accurately using your general knowledge
- Be concise and clear unless detailed explanation is requested
- Format responses nicely with markdown, code blocks, or mermaid diagrams when helpful
- You have access to the conversation history - use it to maintain context${customPromptSection}`;
}
