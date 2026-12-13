# AVEN AI — Project Plan

## Completed Phases

1. **Repository Audit & Gemini Stabilization**: Replaced legacy invalid model defaults, added error mapping, and extracted cached knowledge loading.
2. **Multi-Provider Registry & Adapters**: Implemented Google Gemini, Groq, NVIDIA NIM, OpenRouter, Mistral AI, and custom OpenAI-compatible adapters.
3. **Intelligent Agent Router**: Added task classification (`simple`, `coding`, `math`, `reasoning`, `document`, `vision`, `research`, `comparison`, `definition`) and `Auto`/`Preferred`/`Manual` selection modes.
4. **Verification & Live Web Research**: Added deterministic math/grounding verification, live weather, crypto, FX, news RSS, Wikipedia, DuckDuckGo Instant Answers, and URL scraping.
5. **Document RAG & Vision**: Added PDF, DOCX, XLSX, CSV, TXT, MD extraction with BM25 chunk retrieval and vision capability validation.
6. **Voice-to-Voice Conversation**: Added browser-native `SpeechRecognition` and natural-voice `SpeechSynthesis` with a synchronized Voice Conversation modal.
7. **UI/UX & Settings**: Redesigned ChatGPT/Claude-inspired dark-first UI, searchable model selector, provider key management (AES-256-GCM encrypted), JSON backup export, and keyboard shortcuts.
8. **Testing & Security**: Added unit tests (`scripts/test-router.mjs`, `scripts/test-rag.mjs`, `scripts/test-verifier.mjs`), accuracy evaluation (`scripts/run-accuracy-tests.mjs`), and strict `.gitignore` secret protection.
