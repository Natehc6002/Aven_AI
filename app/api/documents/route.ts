import { NextResponse } from "next/server";
import {
  deleteSessionDocument,
  indexUploadedDocument,
  loadSessionDocuments,
} from "@/lib/rag";

const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const sessionId = searchParams.get("sessionId") || "default";
    const docs = await loadSessionDocuments(sessionId);
    const summaries = docs.map(({ chunks: _c, ...summary }) => summary);
    return NextResponse.json({ documents: summaries });
  } catch (error) {
    console.error("Failed to list documents:", error);
    return NextResponse.json(
      { error: "Failed to list uploaded documents." },
      { status: 500 },
    );
  }
}

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const sessionId = String(formData.get("sessionId") || "default");
    const file = formData.get("file");

    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: "No file was uploaded." },
        { status: 400 },
      );
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: `File "${file.name}" exceeds the 15 MB limit.` },
        { status: 400 },
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const summary = await indexUploadedDocument({
      sessionId,
      fileName: file.name,
      fileType: file.type || "application/octet-stream",
      buffer,
    });

    return NextResponse.json({ document: summary });
  } catch (error) {
    const message =
      error instanceof Error && error.message
        ? error.message
        : "Failed to process uploaded document.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const sessionId = searchParams.get("sessionId") || "default";
    const docId = searchParams.get("docId");
    if (!docId) {
      return NextResponse.json(
        { error: "docId is required." },
        { status: 400 },
      );
    }
    const documents = await deleteSessionDocument(sessionId, docId);
    return NextResponse.json({ documents });
  } catch (error) {
    console.error("Failed to delete document:", error);
    return NextResponse.json(
      { error: "Failed to delete document." },
      { status: 500 },
    );
  }
}
