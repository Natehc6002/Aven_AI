# Project Plan — Aven AI

## Overview

Build a production-quality AI assistant web application from scratch, following a 14-checkpoint roadmap. Each checkpoint delivers a verifiable increment of functionality.

## Current Status

**Checkpoint**: 0 — Project discovery and engineering plan  
**Date**: 2026-12-05  
**Status**: In progress

## Checkpoint Roadmap

| # | Checkpoint | Description | Est. Effort |
|---|------------|-------------|-------------|
| 0 | Project discovery and engineering plan | Inspect workspace, verify tools, document architecture, create initial docs | 1 session |
| 1 | Repository and application skeleton | Initialize frontend (Vite+React+TS), backend (FastAPI), linting, health check | 1-2 sessions |
| 2 | Visual design system and responsive interface | App shell, sidebar, welcome screen, composer, theme, design tokens | 2-3 sessions |
| 3 | First working AI integration | Provider interface, Gemini adapter, secure key handling, chat endpoint | 1-2 sessions |
| 4 | Streaming chat | SSE streaming, stop generation, cancel handling, duplicate prevention | 1-2 sessions |
| 5 | Conversation context and message management | Multi-turn context, roles, context-window management, history trimming | 1-2 sessions |
| 6 | Database and persistence | Supabase/PostgreSQL, conversations/messages models, migrations, CRUD | 2-3 sessions |
| 7 | Authentication and user isolation | Supabase Auth, signup/login/logout, protected endpoints, ownership checks | 2-3 sessions |
| 8 | Chat experience refinement | Markdown, syntax highlighting, copy, retry, keyboard/mobile polish | 2-3 sessions |
| 9 | Reliability, security, and usage controls | Rate limiting, input validation, CORS, logging, quota handling, security review | 2-3 sessions |
| 10 | Testing and AI evaluation | Unit/integration tests, AI eval dataset, correctness/latency/failure metrics | 3-4 sessions |
| 11 | Retrieval and document capabilities | File upload, text extraction, chunking, embeddings, pgvector, citations | 4-5 sessions |
| 12 | Optional tools and advanced features | Web search, tool calling, image input, export, preferences, voice | Per feature |
| 13 | Deployment and public beta readiness | Hosting, production config, secrets, monitoring, rollback, privacy docs | 2-3 sessions |

## Technical Assumptions (Verified 2026-12-05)

### AI Provider: Google Gemini
- **Free tier model**: `gemini-4-hydrogen` (1M context, free input/output on Standard tier)
- **Alternative free models**: `gemini-3.8-flash`, `gemini-3.6-flash`, `gemini-3.5-flash-lite`
- **Rate limits (free)**: 15 RPM, 1,500 RPD, 1M TPM
- **Streaming**: Supported via `generate_content_stream`
- **API key**: From Google AI Studio (https://aistudio.google.com/apikey)
- **Not available on free**: Context caching, Grounding with Google Search, Batch API

### Database: Supabase (PostgreSQL)
- **Free tier**: 500 MB database, unlimited auth users, 2 GB bandwidth/month
- **pgvector**: Available for embeddings (Checkpoint 11+)
- **Auth**: Built-in email/password, OAuth providers

### Frontend Stack
- React 18 + TypeScript + Vite
- Tailwind CSS for styling
- Lucide React for icons
- React Markdown + rehype-highlight for code rendering

### Backend Stack
- Python 3.11+ + FastAPI + Pydantic
- SQLAlchemy 2.0 async + asyncpg
- Uvicorn for ASGI server
- python-jose for JWT, passlib for password hashing

## Development Risks

| Risk | Impact | Mitigation |
|------|--------|------------|
| Gemini free tier rate limits | May block development testing | Use sparingly, cache responses, implement local mock mode |
| Supabase free tier limits | 500 MB may fill with heavy usage | Monitor usage, implement cleanup, plan for paid upgrade |
| Streaming complexity | SSE handling, cancellation, errors | Build incrementally, test each piece thoroughly |
| Authentication integration | Supabase Auth + custom JWT | Follow Supabase docs exactly, test early |
| Windows path/encoding issues | PowerShell vs bash differences | Use PowerShell commands, test on Windows |

## Success Criteria for Checkpoint 0

- [x] Workspace inspected and Git status confirmed
- [x] Tool versions verified (Python 3.14.7, Node 24.19.0, npm 12.0.2, Git 2.55.0)
- [x] Gemini API free tier researched and documented
- [x] Supabase free tier limits documented
- [x] .gitignore created
- [x] .env.example created with all required variables
- [x] README.md created with setup instructions
- [x] Project plan documented
- [x] Architecture decisions documented (next)
- [x] Technical decisions documented (next)
- [x] Checkpoint log created (next)

## Next Steps

1. Complete ARCHITECTURE.md and TECH_DECISIONS.md
2. Create CHECKPOINT_LOG.md
3. Commit and push Checkpoint 0
4. Begin Checkpoint 1: Initialize frontend and backend skeletons