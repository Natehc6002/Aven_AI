# Architecture — Aven AI

## High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        CLIENT (Browser)                         │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐              │
│  │   Sidebar   │  │  Chat Area  │  │  Composer   │              │
│  │  (History)  │  │  (Messages) │  │  (Input)    │              │
│  └──────┬──────┘  └──────┬──────┘  └──────┬──────┘              │
│         │                │                │                      │
│         └────────────────┼────────────────┘                      │
│                          ▼                                       │
│              ┌─────────────────────┐                             │
│              │   API Service       │                             │
│              │  (fetch + SSE)      │                             │
│              └──────────┬──────────┘                             │
└─────────────────────────┼────────────────────────────────────────┘
                          │ HTTPS
                          ▼
┌─────────────────────────────────────────────────────────────────┐
│                      BACKEND (FastAPI)                          │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐              │
│  │   API       │  │  Services   │  │  Providers  │              │
│  │   Routes    │──│  (Chat,     │──│  (Gemini,   │              │
│  │             │  │   Auth,     │  │   Future)   │              │
│  └──────┬──────┘  │   Convers.) │  └──────┬──────┘              │
│         │         └──────┬──────┘         │                      │
│         │                │                │                      │
│         ▼                ▼                ▼                      │
│  ┌─────────────────────────────────────────────┐                │
│  │           REPOSITORY LAYER                  │                │
│  │  (Conversations, Messages, Users, Documents)│                │
│  └────────────────────┬────────────────────────┘                │
│                       ▼                                          │
│  ┌─────────────────────────────────────────────┐                │
│  │           DATABASE (PostgreSQL)             │                │
│  │  ┌─────────┐ ┌─────────┐ ┌─────────┐       │                │
│  │  │  Users  │ │ Convos  │ │Messages │ ...   │                │
│  │  └─────────┘ └─────────┘ └─────────┘       │                │
│  └─────────────────────────────────────────────┘                │
└─────────────────────────────────────────────────────────────────┘
```

## Component Responsibilities

### Frontend (`frontend/src/`)

| Layer | Responsibility |
|-------|----------------|
| `components/` | Reusable UI primitives (Button, Input, Avatar, ScrollArea, etc.) |
| `features/` | Feature-specific components (ChatSidebar, MessageList, Composer, etc.) |
| `hooks/` | Custom React hooks (useChat, useConversations, useAuth, useStreaming) |
| `lib/` | Utilities (date formatting, markdown parsing, API client, constants) |
| `pages/` | Route-level components (ChatPage, LoginPage, SettingsPage) |
| `services/` | API communication (chatApi, authApi, conversationApi) |
| `styles/` | Global CSS, Tailwind config, design tokens |
| `types/` | TypeScript interfaces shared with backend schemas |

### Backend (`backend/app/`)

| Layer | Responsibility |
|-------|----------------|
| `api/` | FastAPI route definitions, request/response handling, dependency injection |
| `core/` | Configuration (settings), security (JWT, password hashing), database session |
| `models/` | SQLAlchemy ORM models (User, Conversation, Message, Document) |
| `providers/` | AI provider abstraction + adapters (GeminiAdapter, BaseProvider) |
| `repositories/` | Data access layer (CRUD operations, queries, pagination) |
| `schemas/` | Pydantic models for request/response validation and serialization |
| `services/` | Business logic (ChatService, AuthService, ConversationService) |
| `main.py` | FastAPI app factory, middleware, lifespan events, exception handlers |

## Data Flow: Send Message

```
User types message → Composer onSubmit
    │
    ▼
useChat.sendMessage() → chatApi.sendMessage(conversationId, content)
    │
    ▼
POST /api/v1/conversations/{id}/messages
    │
    ▼
ChatService.send_message()
    │  ├─ Validate conversation ownership
    │  ├─ Load conversation history (last N messages)
    │  ├─ Build provider request (system prompt + history + new message)
    │  ├─ Call provider.stream_response()
    │  │     │
    │  │     ▼
    │  │  GeminiAdapter.stream() → yields tokens via SSE
    │  │     │
    │  │     ▼
    │  ├─ Persist user message
    │  ├─ Persist assistant message (accumulated)
    │  └─ Return streaming response
    │
    ▼
Frontend receives SSE → updates message state token-by-token
    │
    ▼
MessageList re-renders with streaming content
```

## Data Flow: Load Conversation History

```
ChatPage mounts → useConversations.loadConversation(id)
    │
    ▼
GET /api/v1/conversations/{id}
    │
    ▼
ConversationService.get_conversation()
    │  ├─ Verify ownership
    │  ├─ Query conversation + messages (paginated)
    │  └─ Return serialized data
    │
    ▼
Frontend renders MessageList with history
```

## AI Provider Abstraction

```python
# Base interface (backend/app/providers/base.py)
class BaseProvider(ABC):
    @abstractmethod
    async def stream_response(
        self,
        messages: List[Message],
        system_prompt: str,
        model: str,
        temperature: float,
        max_tokens: int,
    ) -> AsyncGenerator[str, None]:
        """Yield response tokens as they arrive."""
        ...

    @abstractmethod
    async def count_tokens(self, text: str) -> int:
        """Estimate token count for context management."""
        ...

    @property
    @abstractmethod
    def model_context_limit(self) -> int:
        """Maximum context window for the configured model."""
        ...

# Gemini implementation (backend/app/providers/gemini.py)
class GeminiAdapter(BaseProvider):
    def __init__(self, api_key: str, model: str = "gemini-4-hydrogen"):
        self.client = genai.Client(api_key=api_key)
        self.model = model
```

## Database Schema (Initial)

```sql
-- Users (managed by Supabase Auth, extended in public schema)
CREATE TABLE users (
    id UUID PRIMARY KEY REFERENCES auth.users(id),
    email TEXT UNIQUE NOT NULL,
    display_name TEXT,
    avatar_url TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Conversations
CREATE TABLE conversations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL DEFAULT 'New Conversation',
    model TEXT NOT NULL DEFAULT 'gemini-4-hydrogen',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_conversations_user_id ON conversations(user_id);
CREATE INDEX idx_conversations_updated_at ON conversations(updated_at DESC);

-- Messages
CREATE TABLE messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
    content TEXT NOT NULL,
    token_count INTEGER,
    model TEXT,
    finish_reason TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_messages_conversation_id ON messages(conversation_id);
CREATE INDEX idx_messages_created_at ON messages(conversation_id, created_at);
```

## Security Architecture

- **API Keys**: Only on backend, never exposed to frontend
- **Authentication**: Supabase Auth (JWT) → validated on each request
- **Authorization**: Row-level security (RLS) in PostgreSQL + service-layer checks
- **CORS**: Restricted to configured origins only
- **Rate Limiting**: Per-user, per-endpoint (token bucket)
- **Input Validation**: Pydantic on all endpoints
- **Output Sanitization**: Markdown rendering with XSS protection

## Configuration Management

```python
# backend/app/core/config.py
class Settings(BaseSettings):
    # App
    app_name: str = "Aven AI"
    debug: bool = False
    log_level: str = "INFO"

    # AI Provider
    gemini_api_key: str
    gemini_model: str = "gemini-4-hydrogen"
    gemini_timeout_seconds: int = 60

    # Database
    database_url: str
    supabase_url: str
    supabase_anon_key: str
    supabase_service_role_key: str

    # Auth
    jwt_secret: str
    jwt_algorithm: str = "HS256"
    jwt_expiration_minutes: int = 60

    # CORS
    cors_origins: List[str] = ["http://localhost:5173"]

    # Rate Limiting
    rate_limit_rpm: int = 60
    rate_limit_rph: int = 1000

    class Config:
        env_file = ".env"
        case_sensitive = False
```

## Error Handling Strategy

| Layer | Approach |
|-------|----------|
| Provider | Normalize to `ProviderError` with code, message, retryable flag |
| Service | Wrap in `ServiceError`, log with context, don't leak internals |
| API | Map to appropriate HTTP status, return `ErrorResponse` schema |
| Frontend | Catch in `useChat`/`useConversations`, show user-friendly toast |

## Monitoring & Observability (Future)

- Structured JSON logging (request_id, user_id, latency, tokens)
- Metrics: request count, error rate, latency percentiles, token usage
- Tracing: OpenTelemetry for distributed tracing
- Alerts: Error rate spikes, quota exhaustion, latency degradation