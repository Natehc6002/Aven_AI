# AVEN AI — Checkpoint Log

| Milestone | Description | Verification |
|---|---|---|
| Security & Env | Enforced `.env*` ignore rules and verified `.env.local` untracked | `git check-ignore -v .env.local` |
| Multi-Provider Registry | Added Gemini, Groq, NVIDIA NIM, OpenRouter, Mistral AI, and custom providers | Live `/api/models` & `/api/chat` tests |
| Agent Router & Fallback | Added `Auto`/`Preferred`/`Manual` routing, cooldowns, and Free-Only Mode | `scripts/test-router.mjs` (4/4 pass) |
| Accuracy & Verifier | Added deterministic math check and ungrounded-claim detection | `scripts/test-verifier.mjs` (4/4 pass) |
| Document RAG | Added PDF/DOCX/XLSX/CSV/TXT/MD chunking and BM25 retrieval | `scripts/test-rag.mjs` (2/2 pass) |
| Live Web Research | Added `wttr.in` weather, Binance/CoinGecko crypto, FX, News RSS, Wikipedia, DDG, URL scrape | Live endpoint verification |
| Voice Conversation | Added `VoiceModal`, natural voice ranking, keyboard shortcuts (`M`, `Esc`), live dictation banner | `tsc --noEmit` & manual flow check |
| UI/UX & Settings | Added `Ctrl/Cmd+K` search, `Ctrl/Cmd+Shift+O` new chat, JSON export, latency/success stats | `tsc --noEmit` & production `next build` |
| API Hardening | Added `/api/health`, message length limits, and temperature clamping | `tsc --noEmit` |
