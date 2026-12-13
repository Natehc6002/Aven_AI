# AVEN AI — Intelligent Multi-Provider AI Assistant

AVEN AI is a fast, streaming, multi-provider AI assistant built with **Next.js 15**, **React 19**, **TypeScript**, and **Tailwind CSS**. It combines an intelligent model router, automatic free-tier fallback, evidence-based answer verification, live web/weather/crypto/news retrieval, document RAG, vision support, and voice-to-voice conversation.

## Key Features

- **Multi-Provider Architecture**: Supports **Google Gemini**, **Groq**, **NVIDIA NIM**, **OpenRouter**, **Mistral AI**, and custom OpenAI-compatible endpoints.
- **Intelligent Agent Router**: Automatically routes queries (`Auto`, `Preferred`, or `Manual` modes) based on task type (`simple`, `coding`, `math`, `reasoning`, `document`, `vision`, `research`, `comparison`, `definition`) and observed provider latency/reliability.
- **Free-Only Mode & Automatic Fallback**: Enforces zero-cost / free-tier models when enabled and automatically switches providers on HTTP `402`, `429`, `503`, or timeouts while attributing the exact model used.
- **Live Internet & Article Retrieval**: Fetches real-time weather (`wttr.in` / Open-Meteo), crypto prices (Binance / CoinGecko), currency exchange rates (`open.er-api.com`), Google News RSS, Wikipedia extracts, DuckDuckGo Instant Answers, and direct URL article scraping.
- **Document RAG & Vision**: Extracts and chunks **PDF** (with page numbers), **DOCX**, **XLSX**, **CSV**, **TXT**, and **MD** files using BM25 retrieval, plus **PNG/JPG/JPEG/WEBP** image analysis on vision-capable models.
- **Voice-to-Voice Conversation**: Browser-native `SpeechRecognition` and natural-voice `SpeechSynthesis` with a live Voice Conversation modal, mute, pause/resume, stop speaking, stop generating, and keyboard shortcuts (`M` to mute, `Esc` to close).
- **Security**: API keys remain strictly on the server (`.env.local` + AES-256-GCM encrypted `.aven-config.json`), masked in UI responses, and excluded from Git.

## Quick Start

1. Install dependencies:

```bash
npm install
```

2. Configure environment variables:

```bash
cp .env.example .env.local
```

Add at least one free provider key in `.env.local` (for example `GROQ_API_KEY`, `GEMINI_API_KEY`, `NVIDIA_API_KEY`, or `OPENROUTER_API_KEY`).

3. Run the development server:

```bash
npm run dev
```

Open `http://localhost:3000` in Chrome or Edge.

## Testing

```bash
npx tsc --noEmit
node --experimental-strip-types scripts/test-router.mjs
node --experimental-strip-types scripts/test-rag.mjs
node --experimental-strip-types scripts/test-verifier.mjs
```
