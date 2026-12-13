import { promises as fs } from "fs";
import path from "path";

interface CachedFile {
  name: string;
  content: string;
  lower: string;
}

interface CachedKnowledge {
  files: CachedFile[];
  fullText: string;
  loadedAt: number;
  dirMtimeMs: number;
}

const CACHE_TTL_MS = 60_000;
let cachedKnowledge: CachedKnowledge | null = null;

async function loadKnowledgeFiles(): Promise<CachedKnowledge> {
  const now = Date.now();
  const contentDir = path.join(process.cwd(), "content");

  try {
    const stat = await fs.stat(contentDir);
    const dirMtimeMs = stat.mtimeMs;
    if (
      cachedKnowledge &&
      cachedKnowledge.dirMtimeMs === dirMtimeMs &&
      now - cachedKnowledge.loadedAt < CACHE_TTL_MS
    ) {
      return cachedKnowledge;
    }

    const entries = await fs.readdir(contentDir);
    const files: CachedFile[] = [];
    let fullText = "";

    for (const file of entries.sort()) {
      if (file.endsWith(".md") || file.endsWith(".txt")) {
        const filePath = path.join(contentDir, file);
        const content = await fs.readFile(filePath, "utf-8");
        files.push({
          name: file,
          content,
          lower: `${file} ${content}`.toLowerCase(),
        });
        fullText += `\n--- ${file} ---\n${content}\n`;
      }
    }

    cachedKnowledge = {
      files,
      fullText: fullText || "No knowledge files found.",
      loadedAt: now,
      dirMtimeMs,
    };
    return cachedKnowledge;
  } catch (error) {
    console.error("Error reading knowledge files:", error);
    return {
      files: [],
      fullText: "Knowledge base unavailable.",
      loadedAt: now,
      dirMtimeMs: 0,
    };
  }
}

/**
 * Load all .md and .txt files from the `content/` directory (cached).
 */
export async function getKnowledge(): Promise<string> {
  const data = await loadKnowledgeFiles();
  return data.fullText;
}

/**
 * Return only relevant knowledge base files for the user's query to avoid
 * sending ~50KB of unrelated markdown on every simple chat message.
 */
export async function getRelevantKnowledge(query: string): Promise<string> {
  const data = await loadKnowledgeFiles();
  if (data.files.length === 0) return "";

  const q = query.trim().toLowerCase();
  if (!q || q.length < 4) return "";

  // If user explicitly asks about knowledge base / overview / capabilities, return brief index
  if (/\b(knowledge base|your knowledge|what can you help|overview)\b/i.test(q)) {
    return data.files
      .map((f) => `- ${f.name}: ${f.content.slice(0, 260).replace(/\s+/g, " ")}`)
      .join("\n");
  }

  const terms = q
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3);

  if (terms.length === 0) return "";

  const scored = data.files
    .map((f) => {
      let hits = 0;
      for (const t of terms) {
        if (f.lower.includes(t)) hits++;
      }
      return { file: f, hits };
    })
    .filter((s) => s.hits >= 2 || (terms.length === 1 && s.hits === 1))
    .sort((a, b) => b.hits - a.hits)
    .slice(0, 2);

  if (scored.length === 0) return "";

  return scored
    .map((s) => `--- ${s.file.name} ---\n${s.file.content.slice(0, 4000)}`)
    .join("\n\n");
}

/**
 * Build the system instruction combining accuracy rules, formatting guidance,
 * optional relevant knowledge, optional RAG context, optional web research, and user prompt.
 */
export function buildSystemInstruction(options: {
  knowledge?: string;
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

  const knowledgeSection =
    knowledge && knowledge.trim()
      ? `\n\nKNOWLEDGE BASE:\n${knowledge.trim()}`
      : "";

  const ragSection =
    ragContext && ragContext.trim()
      ? `\n\nUPLOADED DOCUMENT CONTEXT (prioritize when answering questions about uploaded files):\n${ragContext.trim()}`
      : "";

  const searchSection =
    searchContext && searchContext.trim()
      ? `\n\nLIVE REAL-TIME INTERNET DATA (retrieved just now — use this directly to answer and cite URLs; do NOT say you cannot access real-time data):\n${searchContext.trim()}`
      : "";

  const formatLine = formattingGuidance
    ? `- Response format: ${formattingGuidance}`
    : "- Be concise, clear, and well-structured";

  const nowLocal = new Date().toString();
  const nowUtc = new Date().toUTCString();

  return `You are AVEN AI, a fast, accurate, and dependable AI assistant.
Current Real-Time Date & Time: ${nowLocal} (UTC: ${nowUtc})

ACCURACY & ANTI-HALLUCINATION RULES:
- Answer the exact question directly without inventing facts or adding unnecessary filler.
- Never fabricate sources, URLs, quotes, or calculations.
- Never claim to have searched the internet unless WEB RESEARCH CONTEXT is provided below.
- Never pretend to have accessed a document unless UPLOADED DOCUMENT CONTEXT is provided below.
- If information is unavailable or ambiguous, state that honestly.
${formatLine}${knowledgeSection}${ragSection}${searchSection}${customPromptSection}`;
}
