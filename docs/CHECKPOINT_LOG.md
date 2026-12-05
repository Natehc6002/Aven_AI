# Checkpoint Log — Aven AI

## Format

Each checkpoint entry records:
- Checkpoint number and name
- Date completed
- Work completed (summary)
- Files changed (key files)
- Tests run (commands + results)
- Git commit hash
- Push status
- Known issues / remaining work
- Next checkpoint

---

## Checkpoint 0: Project Discovery and Engineering Plan

**Date**: 2026-12-05  
**Status**: Completed

### Work Completed
- Inspected workspace: empty repository with only README.md and .git
- Verified development tool versions:
  - Python 3.14.7
  - Node.js 24.19.0
  - npm 12.0.2
  - Git 2.55.0
- Researched Google Gemini API free tier (verified 2026-12-05):
  - **Selected model**: `gemini-4-hydrogen` (free input/output on Standard tier)
  - **Rate limits**: 15 RPM, 1,500 RPD, 1M TPM
  - **Context**: 1M tokens
  - **Streaming**: Supported via `generate_content_stream`
  - **Limitations**: No context caching, no Grounding, no Batch API, content used for product improvement
- Researched Supabase free tier:
  - 500 MB PostgreSQL, unlimited auth users, 2 GB bandwidth/month
  - pgvector available for embeddings
- Created initial project documentation:
  - `.gitignore`
  - `.env.example`
  - `README.md` (comprehensive setup guide)
  - `docs/PROJECT_PLAN.md`
  - `docs/ARCHITECTURE.md`
  - `docs/TECH_DECISIONS.md`
  - `docs/CHECKPOINT_LOG.md` (this file)

### Files Changed
```
.gitignore
.env.example
README.md
docs/PROJECT_PLAN.md
docs/ARCHITECTURE.md
docs/TECH_DECISIONS.md
docs/CHECKPOINT_LOG.md
```

### Tests Run
- No automated tests yet (Checkpoint 10)
- Manual verification: tool versions confirmed, documentation renders correctly

### Git
- **Commit**: `pending` (to be created after this log entry)
- **Push**: `pending`
- **Branch**: `main`

### Known Issues
- None at this stage

### Next Checkpoint
**Checkpoint 1**: Repository and application skeleton
- Initialize frontend (Vite + React + TypeScript + Tailwind)
- Initialize backend (FastAPI + SQLAlchemy + Pydantic)
- Configure linting/formatting (Ruff, ESLint, Prettier)
- Add health check endpoint
- Verify frontend-backend connectivity

---

## Checkpoint 1: Repository and Application Skeleton

**Date**: Not started  
**Status**: Pending

### Planned Work
- [ ] Frontend: `npm create vite@latest frontend -- --template react-ts`
- [ ] Frontend: Install Tailwind CSS, Lucide React, React Router, React Markdown
- [ ] Frontend: Configure ESLint + Prettier + TypeScript strict mode
- [ ] Backend: Create `backend/` with `pyproject.toml` / `requirements.txt`
- [ ] Backend: Install FastAPI, Uvicorn, SQLAlchemy, Pydantic, python-jose, passlib, python-multipart
- [ ] Backend: Configure Ruff + pyproject.toml
- [ ] Backend: Create FastAPI app with `/health` endpoint
- [ ] Backend: Add CORS middleware
- [ ] Frontend: Create API client with base URL from env
- [ ] Frontend: Call `/health` on mount, display status
- [ ] Verify both servers start without errors
- [ ] Run linting on both projects

### Acceptance Criteria
- [ ] `npm run dev` starts frontend on port 5173
- [ ] `uvicorn app.main:app --reload` starts backend on port 8000
- [ ] `GET http://localhost:8000/health` returns `{"status": "ok"}`
- [ ] Frontend displays "Backend: Connected" after health check
- [ ] `npm run lint` (frontend) passes
- [ ] `ruff check .` (backend) passes
- [ ] No TypeScript errors (`npm run typecheck` or `tsc --noEmit`)

---

## Checkpoint 2: Visual Design System and Responsive Interface

**Date**: Not started  
**Status**: Pending

### Planned Work
- [ ] Design tokens: colors, spacing, typography, shadows, border radius in Tailwind config
- [ ] Light/dark theme with CSS variables + `useTheme` hook
- [ ] App shell: Header, Sidebar (collapsible), Main chat area
- [ ] Sidebar: Conversation list (mock data), New Chat button
- [ ] Welcome screen: Brand, example prompts, model indicator
- [ ] Message list: User/assistant bubbles, avatar, timestamp
- [ ] Composer: Textarea with auto-resize, Send button, model selector
- [ ] Responsive: Sidebar drawer on mobile (< 768px), bottom sheet composer
- [ ] Polish: Hover states, focus rings, transitions, scrollbars

### Acceptance Criteria
- [ ] Layout works on desktop (1440px) and mobile (375px)
- [ ] Sidebar toggles on mobile
- [ ] Composer expands with content
- [ ] Theme toggle persists in localStorage
- [ ] No visual regressions or broken elements
- [ ] Mock data renders correctly

---

## Checkpoint 3: First Working AI Integration

**Date**: Not started  
**Status**: Pending

### Planned Work
- [ ] Create `BaseProvider` abstract class
- [ ] Implement `GeminiAdapter` using `google-genai` SDK
- [ ] Add provider factory (config-driven)
- [ ] Secure API key handling (Settings, never logged)
- [ ] Create `/api/v1/chat/stream` endpoint (non-persistent, single-turn)
- [ ] Request validation (Pydantic)
- [ ] Error handling: invalid key, quota, timeout, model errors
- [ ] Frontend: Connect Composer to streaming endpoint
- [ ] Display streaming response in message list

### Acceptance Criteria
- [ ] Valid prompt returns real Gemini response
- [ ] Invalid API key returns 401 with clear message
- [ ] Quota error returns 429 with retry guidance
- [ ] Timeout returns 504 with user-friendly message
- [ ] API key never appears in frontend bundle or logs
- [ ] Streaming works (tokens appear progressively)

---

## Checkpoint 4: Streaming Chat

**Date**: Not started  
**Status**: Pending

### Planned Work
- [ ] SSE implementation in FastAPI (`StreamingResponse`)
- [ ] Frontend `EventSource` handling with reconnection
- [ ] Stop generation: AbortController + backend cancellation
- [ ] Duplicate submission prevention (disabled composer during streaming)
- [ ] Handle mid-stream errors (network, provider error)
- [ ] Handle client disconnect cleanup
- [ ] Token accumulation for persistence (Checkpoint 6)

### Acceptance Criteria
- [ ] Text appears token-by-token smoothly
- [ ] Stop button halts generation immediately
- [ ] Stopped message shows partial content with "stopped" indicator
- [ ] Retry works on stopped/failed messages
- [ ] No duplicate requests on double-click
- [ ] Disconnect/reconnect doesn't corrupt state

---

## Checkpoint 5: Conversation Context and Message Management

**Date**: Not started  
**Status**: Pending

### Planned Work
- [ ] Message roles: `system`, `user`, `assistant`
- [ ] Conversation context builder (system prompt + history + new message)
- [ ] Context window management:
  - Token counting (provider.count_tokens)
  - Sliding window: keep system + last N messages within limit
  - Summarization strategy (deferred, log warning if truncated)
- [ ] Prevent invalid sequences (e.g., two user messages in a row)
- [ ] Frontend: `useChat` hook manages message array, streaming state

### Acceptance Criteria
- [ ] Assistant remembers earlier messages in same conversation
- [ ] Context limit respected (no 400 errors from provider)
- [ ] Large conversations don't cause uncontrolled prompt growth
- [ ] System prompt injected correctly

---

## Checkpoint 6: Database and Persistence

**Date**: Not started  
**Status**: Pending

### Planned Work
- [ ] SQLAlchemy models: User, Conversation, Message
- [ ] Alembic migrations (initial schema)
- [ ] Repository layer: CRUD for conversations/messages
- [ ] Service layer: create, list, get, update, delete conversations
- [ ] Pagination for conversation list and message history
- [ ] Frontend: Persist conversations to backend
- [ ] Frontend: Load conversation on select, restore messages
- [ ] Frontend: New conversation, rename, delete (with confirmation)

### Acceptance Criteria
- [ ] Conversations survive page refresh
- [ ] Message order preserved
- [ ] `alembic upgrade head` works from clean DB
- [ ] Delete removes conversation + messages (CASCADE)
- [ ] Rename updates title immediately
- [ ] Pagination loads older messages on scroll

---

## Checkpoint 7: Authentication and User Isolation

**Date**: Not started  
**Status**: Pending

### Planned Work
- [ ] Supabase Auth integration (signup, login, logout, password reset)
- [ ] Frontend: Auth pages (Login, Register, Forgot Password)
- [ ] Frontend: Auth context + protected routes
- [ ] Backend: JWT validation dependency (`get_current_user`)
- [ ] Backend: Ownership checks on all conversation/message endpoints
- [ ] Database: RLS policies on conversations/messages tables
- [ ] Session persistence (refresh token handling)

### Acceptance Criteria
- [ ] Unauthenticated users redirected to login
- [ ] Signup → email confirmation → login works
- [ ] User A cannot access User B's conversations
- [ ] JWT validation rejects expired/tampered tokens
- [ ] Logout clears session
- [ ] Protected API endpoints return 401 without token

---

## Checkpoint 8: Chat Experience Refinement

**Date**: Not started  
**Status**: Pending

### Planned Work
- [ ] Markdown rendering with `react-markdown` + `rehype-highlight`
- [ ] Code syntax highlighting + copy button per block
- [ ] Message copy button (entire message)
- [ ] Retry failed/stopped generation
- [ ] Loading skeletons, empty states, error toasts
- [ ] Keyboard shortcuts: Enter=send, Shift+Enter=newline, Escape=stop
- [ ] Mobile: swipe to open sidebar, pull-to-refresh
- [ ] Conversation title generation (first user message → short title via LLM)

### Acceptance Criteria
- [ ] Code blocks render with correct highlighting
- [ ] Copy buttons work (code + message)
- [ ] Retry regenerates from same context
- [ ] All states have appropriate UI (loading, empty, error)
- [ ] Keyboard navigation works end-to-end
- [ ] Mobile experience is smooth
- [ ] Titles generated for new conversations (optional)

---

## Checkpoint 9: Reliability, Security, and Usage Controls

**Date**: Not started  
**Status**: Pending

### Planned Work
- [ ] Rate limiting: per-user token bucket (RPM, RPH)
- [ ] Request size limits (body, message length)
- [ ] Input validation on all endpoints (Pydantic)
- [ ] Security headers (CSP, HSTS, X-Frame-Options)
- [ ] CORS: strict origin validation
- [ ] Structured logging (JSON, request_id, user_id, latency)
- [ ] Provider quota exhaustion handling (429 with retry-after)
- [ ] Transient error retry with exponential backoff
- [ ] Usage tracking: tokens per conversation, per user, per day
- [ ] Dependency vulnerability scan (`pip-audit`, `npm audit`)
- [ ] Secret scanning (pre-commit hook)

### Acceptance Criteria
- [ ] Rate limit returns 429 with `Retry-After` header
- [ ] Oversized requests rejected with 413
- [ ] Invalid input returns 422 with field errors
- [ ] Security headers present on all responses
- [ ] Logs contain request_id, no sensitive data
- [ ] Quota errors are user-understandable
- [ ] No high/critical vulnerabilities in dependencies
- [ ] No secrets in git history

---

## Checkpoint 10: Testing and AI Evaluation

**Date**: Not started  
**Status**: Pending

### Planned Work
- [ ] Backend: pytest + httpx for API tests
- [ ] Backend: Unit tests for providers, services, repositories
- [ ] Backend: Integration tests for auth, conversations, streaming
- [ ] Frontend: Vitest + React Testing Library for components
- [ ] Frontend: Hook tests (useChat, useConversations, useAuth)
- [ ] E2E: Playwright for critical flows (login → chat → persist)
- [ ] AI Evaluation Dataset:
  - General knowledge (5 questions)
  - Coding (5 questions)
  - Reasoning (5 questions)
  - Multi-turn context (3 conversations)
  - Ambiguous/unanswerable (5 questions)
  - Current info (5 questions)
- [ ] Evaluation metrics: Correctness, instruction following, hallucination rate, latency, failure rate, token usage
- [ ] CI: GitHub Actions for lint, typecheck, test

### Acceptance Criteria
- [ ] All unit/integration tests pass
- [ ] E2E tests pass on CI
- [ ] AI evaluation results documented
- [ ] Known failure modes documented
- [ ] No critical failing tests

---

## Checkpoint 11: Retrieval and Document Capabilities

**Date**: Not started  
**Status**: Pending

### Planned Work
- [ ] File upload endpoint (multipart, size/type validation)
- [ ] Text extraction: PDF (pypdf), DOCX, TXT, MD
- [ ] Chunking strategy (semantic, fixed-size overlap)
- [ ] Embeddings: `gemini-embedding-2` (free tier evaluation)
- [ ] pgvector schema + index (HNSW)
- [ ] Retrieval service: similarity search + reranking
- [ ] Citation metadata: source doc, chunk, page, score
- [ ] Per-user document isolation (RLS + service checks)
- [ ] Retrieval evaluation (precision@k, recall@k)

### Acceptance Criteria
- [ ] Uploaded documents are processed and searchable
- [ ] Citations reference actual source chunks
- [ ] Unsupported formats rejected safely
- [ ] Users cannot access other users' documents
- [ ] Free tier embedding costs evaluated and documented

---

## Checkpoint 12: Optional Tools and Advanced Features

**Date**: Not started  
**Status**: Pending

### Features (Evaluate Individually)
- [ ] Web search with Grounding (paid tier)
- [ ] Tool calling / function calling
- [ ] Image input (multimodal)
- [ ] Conversation export (JSON, Markdown, PDF)
- [ ] User preferences (model, temperature, theme)
- [ ] Model selection UI
- [ ] Voice input (Web Speech API) / output (TTS)
- [ ] Conversation sharing (public links)
- [ ] Usage dashboard

---

## Checkpoint 13: Deployment and Public Beta Readiness

**Date**: Not started  
**Status**: Pending

### Planned Work
- [ ] Hosting selection (Vercel/Netlify frontend, Railway/Render/Fly.io backend)
- [ ] Production environment variables
- [ ] Supabase production project (separate from dev)
- [ ] Database migrations in CI/CD
- [ ] CORS: production origins only
- [ ] Build: `npm run build` + Docker image for backend
- [ ] Health checks, readiness probes
- [ ] Logging aggregation
- [ ] Error tracking (Sentry or similar)
- [ ] Rollback procedure documented
- [ ] Privacy policy, terms of service, data retention docs
- [ ] Load test (k6 or similar)
- [ ] Staging deployment → smoke tests → production

### Acceptance Criteria
- [ ] Production build succeeds
- [ ] Streaming works in production
- [ ] Auth works in production
- [ ] Rate limiting enforced
- [ ] Secrets not in repo or logs
- [ ] Rollback tested
- [ ] Legal docs published