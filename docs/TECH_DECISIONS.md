# Technical Decisions — Aven AI

## Decision Log

Each decision records the context, options considered, and rationale. Decisions are numbered chronologically.

---

### ADR-001: Frontend Framework — React + TypeScript + Vite

**Date**: 2026-12-05  
**Status**: Accepted

**Context**: Need a modern, performant frontend stack with good TypeScript support and fast development experience.

**Options Considered**:
1. React + TypeScript + Vite (chosen)
2. Next.js (App Router)
3. SvelteKit + TypeScript
4. Vue 3 + TypeScript + Vite

**Decision**: React + TypeScript + Vite

**Rationale**:
- Vite provides fastest dev server and HMR
- React ecosystem is largest for AI chat components (markdown, syntax highlighting, streaming)
- TypeScript support is first-class
- Team familiarity (beginner-friendly with abundant resources)
- No SSR needed initially — SPA is simpler for auth + streaming
- Can migrate to Next.js later if SEO/SSR becomes necessary

**Consequences**:
- Manual routing setup (React Router)
- No built-in API routes (backend is separate)
- Bundle size larger than Svelte/Vue

---

### ADR-002: Styling — Tailwind CSS

**Date**: 2026-12-05  
**Status**: Accepted

**Context**: Need a utility-first CSS framework for rapid, consistent, responsive UI development.

**Options Considered**:
1. Tailwind CSS (chosen)
2. CSS Modules + custom properties
3. Styled Components / Emotion
4. MUI / Chakra UI / shadcn/ui

**Decision**: Tailwind CSS

**Rationale**:
- Utility-first matches component-driven development
- Design tokens (colors, spacing, typography) centralized in `tailwind.config.js`
- No context switching between HTML and CSS files
- Excellent responsive utilities (`md:`, `lg:`, `xl:`)
- Small production bundle (purges unused styles)
- Compatible with headless UI libraries (Radix, Headless UI) for accessible components

**Consequences**:
- Learning curve for utility classes
- HTML can become verbose
- Requires build step (PostCSS)

---

### ADR-003: Backend Framework — FastAPI (Python)

**Date**: 2026-12-05  
**Status**: Accepted

**Context**: Need an async-first Python web framework with automatic OpenAPI docs, validation, and good AI/ML ecosystem.

**Options Considered**:
1. FastAPI (chosen)
2. Starlette (lower-level)
3. Flask + async (not truly async)
4. Django + Ninja (heavier)
5. Node.js/Express (polyglot)

**Decision**: FastAPI

**Rationale**:
- Native async/await support critical for streaming
- Pydantic integration for validation + serialization
- Automatic OpenAPI/Swagger docs
- Excellent dependency injection system
- Strong typing throughout
- Growing ecosystem, good for AI/ML integration
- Uvicorn/Gunicorn for production ASGI serving

**Consequences**:
- Python 3.11+ required
- Async database driver needed (asyncpg)
- Team must learn async patterns

---

### ADR-004: Database — Supabase (PostgreSQL)

**Date**: 2026-12-05  
**Status**: Accepted

**Context**: Need a managed PostgreSQL with built-in auth, row-level security, and generous free tier.

**Options Considered**:
1. Supabase (chosen)
2. Neon (serverless Postgres)
3. Railway / Render / Fly.io managed Postgres
4. Local PostgreSQL + self-hosted auth
5. SQLite (dev only)

**Decision**: Supabase

**Rationale**:
- **Free tier**: 500 MB DB, unlimited auth users, 2 GB bandwidth
- **Built-in Auth**: Email/password, OAuth, JWT, RLS policies
- **pgvector**: Available for embeddings (Checkpoint 11+)
- **Realtime**: WebSocket subscriptions for live updates (future)
- **Dashboard**: SQL editor, auth management, logs
- **PostgreSQL compatibility**: No vendor lock-in, can migrate
- **CLI**: Local development with `supabase start`

**Consequences**:
- Vendor dependency on Supabase platform
- Free tier limits may require upgrade for production
- RLS policies add complexity

---

### ADR-005: AI Provider — Google Gemini (gemini-4-hydrogen)

**Date**: 2026-12-05  
**Status**: Accepted

**Context**: Need a capable LLM with generous free tier for development and initial launch.

**Options Considered**:
1. Google Gemini `gemini-4-hydrogen` (chosen)
2. Google Gemini `gemini-3.8-flash`
3. OpenAI GPT-4o-mini (paid)
4. Anthropic Claude Haiku (paid)
5. Local models (Ollama, LM Studio) — no GPU

**Decision**: Google Gemini `gemini-4-hydrogen`

**Rationale** (verified 2026-12-05):
- **Free tier**: Free input/output tokens on Standard tier
- **Model quality**: Latest Gemini 4 generation, 1M context window
- **Rate limits**: 15 RPM, 1,500 RPD, 1M TPM — sufficient for dev
- **Streaming**: Native `generate_content_stream` support
- **Multimodal**: Text, image, audio, video, documents
- **API key**: Simple Google AI Studio key, no billing setup required
- **SDK**: Official `google-genai` Python package

**Limitations Documented**:
- Content may be used to improve Google products
- No context caching on free tier
- No Grounding with Google Search on free tier
- No Batch API on free tier
- Rate limits are strict — implement caching/mock mode for dev

**Alternatives if quota exhausted**:
- `gemini-3.8-flash` (also free, older gen)
- `gemini-3.5-flash-lite` (free, smaller)
- Mock provider for offline development

---

### ADR-006: AI Provider Abstraction — Interface + Adapters

**Date**: 2026-12-05  
**Status**: Accepted

**Context**: Avoid tight coupling to Gemini; enable future providers (OpenAI, Anthropic, local).

**Decision**: Define `BaseProvider` abstract class with `GeminiAdapter` implementation.

**Interface**:
```python
class BaseProvider(ABC):
    @abstractmethod
    async def stream_response(...) -> AsyncGenerator[str, None]: ...
    @abstractmethod
    async def count_tokens(text: str) -> int: ...
    @property
    @abstractmethod
    def model_context_limit(self) -> int: ...
```

**Rationale**:
- Single responsibility: provider only handles API communication
- Service layer owns conversation logic, context management, persistence
- Easy to add `OpenAIAdapter`, `AnthropicAdapter`, `LocalAdapter`
- Testable with `MockProvider`
- Configuration-driven model selection

---

### ADR-007: Streaming Transport — Server-Sent Events (SSE)

**Date**: 2026-12-05  
**Status**: Accepted

**Context**: Need real-time token streaming from backend to frontend.

**Options Considered**:
1. Server-Sent Events (SSE) (chosen)
2. WebSockets
3. Polling (long-poll)
4. HTTP streaming (chunked transfer)

**Decision**: SSE

**Rationale**:
- Simpler than WebSockets (unidirectional, auto-reconnect, HTTP/2 friendly)
- Native `EventSource` API in browsers
- Works through proxies/CDNs without config
- FastAPI `StreamingResponse` supports SSE natively
- Lower overhead than WebSocket handshake
- Sufficient for server→client streaming (client→server is regular POST)

**Implementation**:
```python
# Backend
async def event_generator():
    async for token in provider.stream_response(...):
        yield f"data: {json.dumps({'token': token})}\n\n"
    yield f"data: {json.dumps({'done': True})}\n\n"

return StreamingResponse(event_generator(), media_type="text/event-stream")

# Frontend
const eventSource = new EventSource(url);
eventSource.onmessage = (e) => { const data = JSON.parse(e.data); ... };
```

---

### ADR-008: Authentication — Supabase Auth + Custom JWT Validation

**Date**: 2026-12-05  
**Status**: Accepted

**Context**: Need secure user authentication with session management and backend validation.

**Decision**: Supabase Auth for signup/login/password reset + custom JWT validation in FastAPI.

**Flow**:
1. Frontend: `supabase.auth.signUp()` / `signInWithPassword()` → returns JWT
2. Frontend: Stores JWT in memory (or httpOnly cookie), sends `Authorization: Bearer <jwt>`
3. Backend: `JWTBearer` dependency validates JWT using Supabase JWKS or shared secret
4. Backend: Extracts `user_id` from token, scopes all queries to that user

**Rationale**:
- Supabase handles auth UI flows, email confirmation, password reset
- JWT validation in FastAPI is standard (`python-jose`)
- Row-level security in PostgreSQL as defense-in-depth
- No custom auth implementation needed

---

### ADR-009: State Management — React Hooks + Context (No Redux/Zustand)

**Date**: 2026-12-05  
**Status**: Accepted

**Context**: Need client-side state for chat, conversations, auth, UI.

**Decision**: React built-in `useState`, `useReducer`, `useContext` + custom hooks.

**Rationale**:
- Chat state is naturally component-scoped (per conversation)
- `useChat` hook encapsulates all chat logic (messages, streaming, sending)
- `useConversations` hook manages sidebar list
- `AuthContext` for user session
- Avoids boilerplate of Redux/Zustand for this scale
- Easy to migrate to Zustand later if needed

---

### ADR-010: Markdown Rendering — React Markdown + rehype-highlight

**Date**: 2026-12-05  
**Status**: Accepted

**Context**: Need safe, performant markdown rendering with code syntax highlighting.

**Decision**: `react-markdown` + `rehype-highlight` + `remark-gfm`

**Rationale**:
- `react-markdown`: React-native, secure (no `dangerouslySetInnerHTML` by default)
- `rehype-highlight`: Uses highlight.js for syntax highlighting
- `remark-gfm`: GitHub Flavored Markdown (tables, strikethrough, task lists)
- Extensible for custom components (copy button, file renderers)

**Security**: Configure `allowedElements`/`allowedAttributes` to prevent XSS.

---

### ADR-011: Icon Library — Lucide React

**Date**: 2026-12-05  
**Status**: Accepted

**Context**: Need a lightweight, consistent icon set.

**Decision**: Lucide React

**Rationale**:
- Tree-shakeable (only imports used icons)
- 1000+ icons, consistent stroke-based style
- React components, TypeScript support
- Lightweight (~50KB for full set, less with tree-shaking)
- MIT license

---

### ADR-012: API Versioning — URL Prefix `/api/v1/`

**Date**: 2026-12-05  
**Status**: Accepted

**Context**: Need stable API contracts for frontend-backend communication.

**Decision**: All endpoints under `/api/v1/` with version in URL.

**Structure**:
```
/api/v1/auth/*           # Login, register, me, refresh
/api/v1/conversations/   # CRUD + messages
/api/v1/conversations/{id}/messages      # Send message (streaming)
/api/v1/conversations/{id}/messages/{msgId}/retry
/api/v1/users/me         # Profile, settings
```

---

### ADR-013: Error Response Format — RFC 7807 Problem Details

**Date**: 2026-12-05  
**Status**: Accepted

**Decision**: Standardized error response schema.

```json
{
  "type": "https://aven.ai/errors/validation-error",
  "title": "Validation Error",
  "status": 422,
  "detail": "Request body failed validation",
  "instance": "/api/v1/conversations/123/messages",
  "errors": [
    { "field": "content", "message": "Message cannot be empty" }
  ]
}
```

**Rationale**: Machine-readable, extensible, follows IETF standard.

---

### ADR-014: Conversation Title Generation — Deferred to Checkpoint 8

**Date**: 2026-12-05  
**Status**: Deferred

**Context**: Auto-generate conversation titles from first user message.

**Decision**: Defer. Use "New Conversation" placeholder initially. Implement in Checkpoint 8 using a lightweight model call or heuristic.

**Rationale**: Not critical for MVP. Adds cost and complexity. Can use first 50 chars of first message as fallback.

---

### ADR-015: Local Development Database — Supabase CLI (Docker)

**Date**: 2026-12-05  
**Status**: Accepted

**Decision**: Use `supabase start` for local Postgres + Auth + Studio.

**Rationale**:
- Matches production schema exactly
- Includes pgvector, Realtime, Storage
- No manual Docker Compose maintenance
- `supabase db reset` applies migrations cleanly

**Alternative**: SQLite for ultra-simple dev (no auth, no pgvector) — not recommended.

---

### ADR-016: Python Dependency Management — uv (or pip + requirements.txt)

**Date**: 2026-12-05  
**Status**: Accepted

**Decision**: Use `uv` for fast dependency resolution + `requirements.txt` for compatibility.

**Commands**:
```bash
uv pip install -r requirements.txt
uv pip compile pyproject.toml -o requirements.txt
```

**Rationale**: `uv` is 10-100x faster than pip. `requirements.txt` works everywhere.

---

### ADR-017: Frontend Package Manager — npm

**Date**: 2026-12-05  
**Status**: Accepted

**Decision**: npm (bundled with Node.js)

**Rationale**: No extra install, workspaces support, lockfile, fast enough.

---

### ADR-018: Code Formatting/Linting — Ruff (Python) + ESLint + Prettier (TS)

**Date**: 2026-12-05  
**Status**: Accepted

**Tools**:
- **Backend**: `ruff check .` + `ruff format .` (replaces flake8, black, isort, mypy)
- **Frontend**: `eslint` + `prettier` + `typescript-eslint`

**Rationale**: Ruff is extremely fast and comprehensive. ESLint+Prettier is standard for TS.

---

### ADR-019: Git Strategy — Trunk-based with Checkpoint Commits

**Date**: 2026-12-05  
**Status**: Accepted

**Conventions**:
- Branch: `main` only (no long-lived feature branches)
- Commits: One per checkpoint, descriptive message
- Format: `checkpoint-XX: brief description`
- Tags: `checkpoint-XX` for each completed checkpoint
- Push: After each verified checkpoint

**Rationale**: Simple, linear history, matches checkpoint protocol.

---

### ADR-020: Environment Configuration — .env + .env.example

**Date**: 2026-12-05  
**Status**: Accepted

**Decision**: 
- `.env.example` committed (template)
- `.env` gitignored (actual values)
- `.env.local` gitignored (machine-specific overrides)
- Validation at startup (Pydantic Settings)

---

## Decision Index

| ID | Topic | Status |
|----|-------|--------|
| ADR-001 | Frontend Framework | Accepted |
| ADR-002 | Styling | Accepted |
| ADR-003 | Backend Framework | Accepted |
| ADR-004 | Database | Accepted |
| ADR-005 | AI Provider | Accepted |
| ADR-006 | Provider Abstraction | Accepted |
| ADR-007 | Streaming Transport | Accepted |
| ADR-008 | Authentication | Accepted |
| ADR-009 | State Management | Accepted |
| ADR-010 | Markdown Rendering | Accepted |
| ADR-011 | Icon Library | Accepted |
| ADR-012 | API Versioning | Accepted |
| ADR-013 | Error Format | Accepted |
| ADR-014 | Title Generation | Deferred |
| ADR-015 | Local DB | Accepted |
| ADR-016 | Python Deps | Accepted |
| ADR-017 | Frontend Deps | Accepted |
| ADR-018 | Linting/Formatting | Accepted |
| ADR-019 | Git Strategy | Accepted |
| ADR-020 | Env Config | Accepted |