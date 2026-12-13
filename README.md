<div align="center">

<img src="docs/images/aven-banner.svg" alt="AVEN AI Banner" width="100%" />

<br />

**A fast, accurate, multi-provider AI assistant with intelligent routing, automatic free-tier fallback, live web &amp; article retrieval, document RAG, vision, and voice-to-voice conversation.**

[![Next.js](https://img.shields.io/badge/Next.js-15-black?logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-149eca?logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178c6?logo=typescript)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4-06b6d4?logo=tailwindcss)](https://tailwindcss.com/)

</div>

---

## Interface Preview

<div align="center">
  <img src="docs/images/aven-ui-preview.svg" alt="AVEN AI Chat Interface Preview" width="95%" />
</div>

---

## Core Capabilities

- **Multi-Provider AI Engine**: Integrates **Google Gemini**, **Groq**, **NVIDIA NIM**, **OpenRouter**, **Mistral AI**, and custom OpenAI-compatible endpoints through unified streaming adapters.
- **Intelligent Agent Router**: Automatically classifies each query (`simple`, `coding`, `math`, `reasoning`, `document`, `vision`, `research`, `comparison`, `definition`) and selects the optimal model in **Auto**, **Preferred**, or **Manual** mode.
- **Free-Only Mode & Automatic Fallback**: Blocks paid models when `FREE_ONLY_MODE=true` and fails over automatically on HTTP `402`, `429`, `503`, or timeouts while attributing the exact model and latency (`TTFT`, `tok/s`).
- **Accuracy & Hallucination Reduction**: Deterministic arithmetic checks, ungrounded-claim detection, and strict source-grounding instructions.
- **Live Internet & Article Retrieval**: Real-time weather (`wttr.in` / Open-Meteo), crypto prices (Binance / CoinGecko), FX rates (`open.er-api.com`), Google News RSS, Wikipedia extracts, DuckDuckGo Instant Answers, and direct URL scraping.
- **Document RAG & Vision**: Extracts and indexes **PDF** (with page numbers), **DOCX**, **XLSX**, **CSV**, **TXT**, and **MD** files using BM25 retrieval, plus **PNG/JPG/JPEG/WEBP** image analysis on vision-capable models.
- **Voice-to-Voice Conversation**: Browser-native `SpeechRecognition` and natural-voice `SpeechSynthesis` inside a dedicated Voice Conversation modal with mute (`M`), pause/resume, stop speaking, stop generation, and `Esc` close.
- **Security**: API keys stay strictly on the server (`.env.local` + AES-256-GCM encrypted `.aven-config.json`), masked in UI responses, and excluded from Git.

---

## System Architecture

```mermaid
flowchart TB
    subgraph Client["Frontend (React 19 + Next.js App Router)"]
        UI["Chat Interface &amp; Sidebar"]
        MS["Model Selector (Auto / Preferred / Manual)"]
        VM["Voice-to-Voice Modal (Web Speech API)"]
        SM["Settings &amp; Provider Manager"]
    end

    subgraph Server["API &amp; Orchestration Layer"]
        STREAM["POST /api/chat/stream (SSE)"]
        DOCS["/api/documents (Upload &amp; Index)"]
        MODELS["/api/models &amp; /api/providers"]
        ROUTER["Intelligent Agent Router"]
        VERIFIER["Answer Verifier"]
    end

    subgraph Knowledge["Context &amp; Live Retrieval"]
        KB["content/*.md (mtime cached)"]
        RAG["BM25 Document RAG (.aven-uploads/)"]
        WEB["Live Web (wttr.in / CoinGecko / News / Wiki / URL Scrape)"]
    end

    subgraph Providers["Multi-Provider Adapters"]
        GROQ["Groq (Qwen 3.8 27B / GPT-OSS 120B)"]
        GEMINI["Google Gemini (3.5 Flash / 3.8 Flash)"]
        NVIDIA["NVIDIA NIM (Nemotron 3.5)"]
        OR["OpenRouter (:free catalog)"]
        MISTRAL["Mistral AI &amp; Custom OpenAI-Compatible"]
    end

    UI --> STREAM
    VM --> STREAM
    MS --> STREAM
    UI --> DOCS
    SM --> MODELS

    STREAM --> ROUTER
    STREAM --> KB
    STREAM --> RAG
    STREAM --> WEB
    ROUTER --> Providers
    Providers --> VERIFIER
    VERIFIER -->|SSE meta + tokens + metrics| UI
```

### Request & Fallback Flow

```mermaid
sequenceDiagram
    participant User
    participant UI as AVEN AI UI
    participant API as /api/chat/stream
    participant Router as Agent Router
    participant Provider as Primary Provider (e.g. Groq)
    participant Fallback as Fallback Provider (e.g. Gemini)

    User->>UI: Send text or voice message
    UI->>API: POST /api/chat/stream
    API->>Router: Classify task &amp; score eligible free models
    API->>Provider: Stream completion (with RAG / Live Web context)
    alt Primary succeeds
        Provider-->>API: Token stream
        API-->>UI: SSE meta + tokens + TTFT/tok/s + verification
    else HTTP 429 / 503 / 402 / Timeout
        Provider--xAPI: Error (cooldown recorded)
        API->>Fallback: Automatic failover to next eligible free model
        Fallback-->>API: Token stream
        API-->>UI: SSE meta (fallbackUsed: true) + tokens + metrics
    end
```

---

## Step-by-Step Setup & Launch

### 1. Prerequisites
- **Node.js 20+** (recommended: Node.js 22+) and **npm**
- At least **one** free API key from any supported provider:
  - [Google Gemini API Key](https://aistudio.google.com/apikey)
  - [Groq API Key](https://console.groq.com/keys)
  - [NVIDIA NIM API Key](https://build.nvidia.com/)
  - [OpenRouter API Key](https://openrouter.ai/keys)
  - [Mistral AI API Key](https://console.mistral.ai/)

### 2. Clone the Repository
```bash
git clone https://github.com/Natehc6002/Aven_AI.git
cd Aven_AI
```

### 3. Install Dependencies
```bash
npm install
```

### 4. Configure Environment Variables
Copy `.env.example` to `.env.local` and add your API key(s):
```bash
cp .env.example .env.local
```
Example `.env.local` (all provider keys are optional — configure whichever you have):
```env
GEMINI_API_KEY=your_gemini_key
GROQ_API_KEY=your_groq_key
NVIDIA_API_KEY=your_nvidia_key
OPENROUTER_API_KEY=your_openrouter_key
MISTRAL_API_KEY=your_mistral_key
FREE_ONLY_MODE=true
AUTO_MODEL_SELECTION=true
AUTO_FALLBACK=true
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```
> **Security Note**: `.env.local` is ignored by `.gitignore` and must never be committed.

### 5. Run AVEN AI
```bash
# Development mode
npm run dev

# Production build & start
npm run build
npm start
```
Open **`http://localhost:3000`** in Chrome or Edge (recommended for full Web Speech API voice-to-voice support).

### 6. Run Verification & Unit Tests
```bash
npx tsc --noEmit
node scripts/verify-all.mjs
```

---

## Project Structure

```text
├── app/
│   ├── api/
│   │   ├── chat/route.ts           # Non-streaming endpoint (prompt enhancement)
│   │   ├── chat/stream/route.ts    # SSE streaming endpoint (Router + RAG + Web + Verifier)
│   │   ├── documents/route.ts      # Document upload, chunking & deletion
│   │   ├── health/route.ts         # Runtime & provider diagnostics
│   │   ├── models/route.ts         # Central model registry & latency stats
│   │   └── providers/              # Masked provider config & connection testing
│   ├── globals.css                 # Theme & glassmorphism styles
│   ├── icon.svg                    # AVEN AI favicon
│   ├── layout.tsx                  # Root metadata & dark-first layout
│   └── page.tsx                    # Main application entry
├── components/
│   ├── aven-logo.tsx               # Original AVEN AI SVG logo
│   ├── chat-interface.tsx          # Main chat, composer, attachments & streaming UI
│   ├── chat-sidebar.tsx            # Date-grouped history, search (Ctrl+K), rename & delete
│   ├── mermaid.tsx                 # Syntax-highlighted code blocks & Mermaid viewer
│   ├── model-selector.tsx          # Searchable model dropdown & routing mode switcher
│   ├── settings-modal.tsx          # Provider keys, latency stats, voice & data backup
│   └── voice-modal.tsx             # Voice-to-voice conversation popup
├── docs/
│   ├── images/                     # README banner & UI preview SVGs
│   ├── ARCHITECTURE.md
│   ├── CHECKPOINT_LOG.md
│   ├── PROJECT_PLAN.md
│   └── TECH_DECISIONS.md
├── lib/
│   ├── providers/                  # Adapters, encrypted config, registry & fallback manager
│   ├── router/agent-router.ts      # Task classifier & scoring-based model router
│   ├── verification/verifier.ts    # Deterministic math & hallucination checks
│   ├── chat-storage.ts             # Persistent localStorage history & JSON export
│   ├── gemini.ts                   # Gemini client & error sanitizer
│   ├── knowledge.ts                # mtime-cached knowledge loader
│   ├── rag.ts                      # PDF/DOCX/XLSX/CSV/TXT/MD extraction & BM25 retrieval
│   ├── search.ts                   # Live weather, crypto, FX, news, Wiki, DDG & URL scrape
│   └── use-voice.ts                # Web Speech recognition & natural voice synthesis hooks
└── scripts/
    ├── run-accuracy-tests.mjs      # 30-question live accuracy & latency benchmark
    ├── test-rag.mjs                # Document RAG unit tests
    ├── test-router.mjs             # Agent router unit tests
    ├── test-verifier.mjs           # Verifier unit tests
    └── verify-all.mjs              # Combined unit & env security suite
```
