# AVEN AI — Technical Decisions

## 1. Unified Multi-Provider Adapter Pattern
- **Decision**: Use a dedicated `GeminiAdapter` (`@google/genai`) alongside a reusable `OpenAICompatibleAdapter` for Groq, NVIDIA NIM, OpenRouter, Mistral AI, and custom providers.
- **Rationale**: Adding new OpenAI-compatible providers requires only configuration rather than rewriting streaming or error-handling logic.

## 2. Free-Only Mode & Groq-First Fast Routing
- **Decision**: Default `FREE_ONLY_MODE=true` and prioritize Groq (`qwen/qwen3.8-27b` for fast/voice queries, `openai/gpt-oss-120b` for coding/math/reasoning) over slower free auto-routers.
- **Rationale**: Prevents accidental paid credit usage while achieving sub-second first-token latency.

## 3. Lightweight Local BM25 RAG & LocalStorage History
- **Decision**: Store session chat history in browser `localStorage` (with JSON backup export) and uploaded document chunks in `.aven-uploads/` using BM25 keyword + phrase scoring.
- **Rationale**: Zero external database setup required while preserving document page/sheet citations.

## 4. Browser-Native Speech APIs with Natural Voice Ranking
- **Decision**: Use `SpeechRecognition` and `SpeechSynthesis` with automatic scoring to prefer Neural/Natural/Online voices over legacy desktop voices.
- **Rationale**: Zero API cost and immediate client-side interruption/cancellation controls.
