import { promises as fs } from "fs";
import os from "os";
import path from "path";

const UPLOADS_DIR = path.join(
  process.env.VERCEL === "1" ? os.tmpdir() : process.cwd(),
  ".aven-uploads",
);

export interface DocumentChunk {
  id: string;
  docId: string;
  fileName: string;
  location: string; // e.g. "Page 2" or "Sheet: Sales" or "Section 1"
  text: string;
}

export interface StoredDocument {
  id: string;
  fileName: string;
  fileType: string;
  sizeBytes: number;
  chunkCount: number;
  preview: string;
  uploadedAt: string;
  chunks: DocumentChunk[];
}

export interface DocumentSummary {
  id: string;
  fileName: string;
  fileType: string;
  sizeBytes: number;
  chunkCount: number;
  preview: string;
  uploadedAt: string;
}

function sanitizeSessionId(sessionId: string): string {
  return sessionId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 80) || "default";
}

async function getSessionFilePath(sessionId: string): Promise<string> {
  await fs.mkdir(UPLOADS_DIR, { recursive: true });
  return path.join(UPLOADS_DIR, `${sanitizeSessionId(sessionId)}.json`);
}

export async function loadSessionDocuments(
  sessionId: string,
): Promise<StoredDocument[]> {
  try {
    const filePath = await getSessionFilePath(sessionId);
    const raw = await fs.readFile(filePath, "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function saveSessionDocuments(
  sessionId: string,
  docs: StoredDocument[],
): Promise<void> {
  const filePath = await getSessionFilePath(sessionId);
  await fs.writeFile(filePath, JSON.stringify(docs), "utf-8");
}

export async function deleteSessionDocument(
  sessionId: string,
  docId: string,
): Promise<DocumentSummary[]> {
  const docs = await loadSessionDocuments(sessionId);
  const filtered = docs.filter((d) => d.id !== docId);
  await saveSessionDocuments(sessionId, filtered);
  return filtered.map(({ chunks: _c, ...summary }) => summary);
}

export async function clearSessionDocuments(sessionId: string): Promise<void> {
  try {
    const filePath = await getSessionFilePath(sessionId);
    await fs.unlink(filePath);
  } catch {
    // Ignore if not present
  }
}

function splitIntoChunks(
  text: string,
  docId: string,
  fileName: string,
  location: string,
  chunkSize = 950,
  overlap = 150,
): DocumentChunk[] {
  const cleaned = text.replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (!cleaned) return [];

  const chunks: DocumentChunk[] = [];
  let start = 0;
  let idx = 0;

  while (start < cleaned.length) {
    let end = Math.min(start + chunkSize, cleaned.length);
    if (end < cleaned.length) {
      const lastBreak = Math.max(
        cleaned.lastIndexOf("\n\n", end),
        cleaned.lastIndexOf(". ", end),
        cleaned.lastIndexOf("\n", end),
      );
      if (lastBreak > start + chunkSize * 0.5) {
        end = lastBreak + 1;
      }
    }

    const slice = cleaned.slice(start, end).trim();
    if (slice) {
      chunks.push({
        id: `${docId}-c${idx++}`,
        docId,
        fileName,
        location,
        text: slice,
      });
    }

    if (end >= cleaned.length) break;
    start = Math.max(end - overlap, start + 1);
  }

  return chunks;
}

interface ExtractedSection {
  location: string;
  text: string;
}

export async function extractDocumentSections(
  buffer: Buffer,
  fileName: string,
): Promise<ExtractedSection[]> {
  const ext = path.extname(fileName).toLowerCase();

  if (ext === ".txt" || ext === ".md" || ext === ".json" || ext === ".log") {
    return [{ location: "Document", text: buffer.toString("utf-8") }];
  }

  if (ext === ".csv") {
    return [{ location: "CSV Table", text: buffer.toString("utf-8") }];
  }

  if (ext === ".pdf") {
    const { PDFParse } = await import("pdf-parse");
    const parser = new PDFParse({ data: new Uint8Array(buffer) });
    try {
      const result = await parser.getText();
      const pages: ExtractedSection[] = (result.pages || [])
        .filter((p) => p.text && p.text.trim())
        .map((p) => ({
          location: `Page ${p.num}`,
          text: p.text.replace(/\s+/g, " ").trim(),
        }));

      if (pages.length === 0 && result.text?.trim()) {
        pages.push({ location: "PDF", text: result.text.trim() });
      }
      return pages;
    } finally {
      await parser.destroy();
    }
  }

  if (ext === ".docx") {
    const mammoth = await import("mammoth");
    const result = await mammoth.extractRawText({ buffer });
    return [{ location: "DOCX", text: result.value || "" }];
  }

  if (ext === ".xlsx" || ext === ".xls") {
    const XLSX = await import("xlsx");
    const workbook = XLSX.read(buffer, { type: "buffer" });
    const sections: ExtractedSection[] = [];
    for (const sheetName of workbook.SheetNames) {
      const sheet = workbook.Sheets[sheetName];
      const csv = XLSX.utils.sheet_to_csv(sheet);
      if (csv.trim()) {
        sections.push({ location: `Sheet: ${sheetName}`, text: csv });
      }
    }
    return sections;
  }

  throw new Error(
    `Unsupported file format "${ext}". Supported formats: PDF, TXT, MD, DOCX, CSV, XLSX.`,
  );
}

export async function indexUploadedDocument(options: {
  sessionId: string;
  fileName: string;
  fileType: string;
  buffer: Buffer;
}): Promise<DocumentSummary> {
  const { sessionId, fileName, fileType, buffer } = options;
  const docId = `doc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  const sections = await extractDocumentSections(buffer, fileName);
  const chunks: DocumentChunk[] = [];
  for (const sec of sections) {
    chunks.push(...splitIntoChunks(sec.text, docId, fileName, sec.location));
  }

  if (chunks.length === 0) {
    throw new Error(
      `No readable text could be extracted from "${fileName}".`,
    );
  }

  const preview = chunks[0].text.slice(0, 180);
  const newDoc: StoredDocument = {
    id: docId,
    fileName,
    fileType,
    sizeBytes: buffer.length,
    chunkCount: chunks.length,
    preview,
    uploadedAt: new Date().toISOString(),
    chunks,
  };

  const existing = await loadSessionDocuments(sessionId);
  existing.push(newDoc);
  await saveSessionDocuments(sessionId, existing);

  const { chunks: _c, ...summary } = newDoc;
  return summary;
}

const STOP_WORDS = new Set([
  "the",
  "is",
  "at",
  "which",
  "on",
  "a",
  "an",
  "and",
  "or",
  "of",
  "to",
  "in",
  "for",
  "with",
  "that",
  "this",
  "it",
  "as",
  "be",
  "are",
  "was",
  "were",
  "from",
  "by",
  "about",
  "what",
  "how",
  "why",
  "when",
  "where",
  "who",
  "can",
  "you",
  "me",
  "my",
  "please",
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w));
}

/**
 * Retrieve the most relevant chunks from a session's uploaded documents
 * using lightweight BM25-inspired keyword & phrase scoring.
 */
export async function retrieveRelevantChunks(
  sessionId: string,
  query: string,
  topK = 6,
): Promise<string> {
  const docs = await loadSessionDocuments(sessionId);
  if (docs.length === 0) return "";

  const allChunks = docs.flatMap((d) => d.chunks);
  if (allChunks.length === 0) return "";

  // If total chunks are small, return all of them directly
  if (allChunks.length <= topK) {
    return allChunks
      .map((c) => `[Source: ${c.fileName} | ${c.location}]\n${c.text}`)
      .join("\n\n---\n\n");
  }

  const queryTerms = tokenize(query);
  if (queryTerms.length === 0) {
    return allChunks
      .slice(0, topK)
      .map((c) => `[Source: ${c.fileName} | ${c.location}]\n${c.text}`)
      .join("\n\n---\n\n");
  }

  // Document frequency for IDF weighting
  const df = new Map<string, number>();
  const chunkTokens = allChunks.map((c) => {
    const tokens = tokenize(c.text);
    const unique = new Set(tokens);
    for (const t of unique) {
      df.set(t, (df.get(t) || 0) + 1);
    }
    return tokens;
  });

  const N = allChunks.length;
  const scored = allChunks.map((chunk, idx) => {
    const tokens = chunkTokens[idx];
    const tf = new Map<string, number>();
    for (const t of tokens) {
      tf.set(t, (tf.get(t) || 0) + 1);
    }

    let score = 0;
    for (const qt of queryTerms) {
      const freq = tf.get(qt) || 0;
      if (freq > 0) {
        const idf = Math.log(1 + (N - (df.get(qt) || 0) + 0.5) / ((df.get(qt) || 0) + 0.5));
        score += idf * ((freq * 2.2) / (freq + 1.2));
      }
    }

    // Bonus for exact phrase match
    if (chunk.text.toLowerCase().includes(query.toLowerCase().trim())) {
      score += 3;
    }

    return { chunk, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const selected = scored.slice(0, topK).map((s) => s.chunk);

  return selected
    .map((c) => `[Source: ${c.fileName} | ${c.location}]\n${c.text}`)
    .join("\n\n---\n\n");
}
