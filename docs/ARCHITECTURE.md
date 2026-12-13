# AVEN AI — System Architecture

## Overview

AVEN AI is built on **Next.js 15 App Router** with a modular server-side AI orchestration layer and a responsive React 19 client interface.

## Core Modules

### 1. Multi-Provider Layer (`lib/providers/`)
- `types.ts`: Shared interfaces for models, capabilities (`streaming`, `vision`, `toolCalling`), pricing tiers, and adapters.
- `config.ts`: Loads `.env.local` keys and AES-256-GCM encrypted `.aven-config.json` settings, supports key rotation, and masks secrets before returning status to the client.
- `registry.ts`: Central model catalog across Google Gemini, Groq, NVIDIA NIM, OpenRouter, Mistral AI, and custom OpenAI-compatible providers.
- `adapters/gemini.ts` & `adapters/openai-compatible.ts`: Unified streaming adapters with `AbortSignal` support, timeout guards, and sanitized error mapping.
- `manager.ts`: Orchestrates provider execution, cooldown tracking, Free-Only Mode enforcement, automatic fallback, and latency metrics (`firstTokenMs`, `totalMs`, `tokensPerSecond`).

### 2. Intelligent Routing & Verification (`lib/router/`, `lib/verification/`)
- `agent-router.ts`: Classifies question complexity and task type (`simple`, `coding`, `math`, `reasoning`, `document`, `vision`, `research`, `comparison`, `definition`) and scores eligible models using observed reliability and speed.
- `verifier.ts`: Performs deterministic math verification, ungrounded web-claim detection, and completeness checks.

### 3. Knowledge, RAG & Live Web Research (`lib/knowledge.ts`, `lib/rag.ts`, `lib/search.ts`)
- `knowledge.ts`: Directory-mtime cached loader for `content/*.md` with query-relevant filtering.
- `rag.ts`: Extracts text from PDF (page-numbered), DOCX, XLSX, CSV, TXT, and MD files and retrieves top chunks using BM25 scoring.
- `search.ts`: Performs live weather (`wttr.in` / Open-Meteo), crypto (Binance / CoinGecko), FX (`open.er-api.com`), Google News RSS, Wikipedia extracts, DuckDuckGo Instant Answers, and direct URL scraping.

### 4. API Routes (`app/api/`)
- `POST /api/chat/stream`: SSE streaming chat endpoint emitting `meta`, `content`, and `metrics` events.
- `POST /api/chat`: Non-streaming endpoint for prompt enhancement and utility requests.
- `GET/POST/DELETE /api/documents`: Session-scoped document upload, chunking, and deletion.
- `GET /api/models`: Live model registry, provider status, and latency stats.
- `GET/POST/DELETE /api/providers` & `POST /api/providers/test`: Provider configuration and connection testing.
- `GET /api/health`: Runtime diagnostics endpoint.
