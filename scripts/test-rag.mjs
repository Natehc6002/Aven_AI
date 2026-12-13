import assert from "node:assert/strict";
import {
  clearSessionDocuments,
  indexUploadedDocument,
  retrieveRelevantChunks,
} from "../lib/rag.ts";

const sessionId = "unit-test-rag";

try {
  await clearSessionDocuments(sessionId);

  const summary = await indexUploadedDocument({
    sessionId,
    fileName: "architecture-notes.txt",
    fileType: "text/plain",
    buffer: Buffer.from(
      "AVEN AI uses Groq Qwen 3.8 27B for fast voice responses.\n\n" +
        "Document uploads support PDF, DOCX, XLSX, CSV, TXT, and MD with BM25 retrieval.",
      "utf-8",
    ),
  });

  assert.equal(summary.fileName, "architecture-notes.txt");
  assert.ok(summary.chunkCount >= 1);

  const context = await retrieveRelevantChunks(
    sessionId,
    "Which model is used for fast voice responses?",
  );
  assert.ok(context.includes("Qwen 3.8 27B"));
  assert.ok(context.includes("architecture-notes.txt"));

  console.log("RAG unit tests passed (2/2).");
} finally {
  await clearSessionDocuments(sessionId);
}
