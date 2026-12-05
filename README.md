# Aven AI

A high-quality, production-minded AI assistant web application built with modern technologies.

## Features

- **Natural conversational interaction** - Chat with an AI assistant in real-time
- **Streaming responses** - See answers appear token-by-token
- **Persistent conversations** - Your chat history is saved and restored
- **Multi-turn context** - The assistant remembers earlier messages in a conversation
- **Clean, premium UI** - Responsive design that works on desktop and mobile
- **Secure authentication** - User accounts with data isolation
- **Provider-agnostic architecture** - Swap AI providers without rewriting core logic

## Technology Stack

### Frontend
- **React 18** with TypeScript
- **Vite** for fast development and building
- **Tailwind CSS** for styling
- **Lucide React** for icons
- **React Markdown** with syntax highlighting

### Backend
- **Python 3.11+** with **FastAPI**
- **Pydantic** for data validation
- **SQLAlchemy** with async support
- **Supabase** (PostgreSQL + Auth) for persistence

### AI Provider
- **Google Gemini API** (starting with `gemini-4-hydrogen` on free tier)

## Prerequisites

- **Node.js** 18+ and npm
- **Python** 3.11+
- **Git**
- **Google AI Studio API key** (free): https://aistudio.google.com/apikey
- **Supabase account** (free tier): https://supabase.com (for database and auth)

## Windows Setup

### 1. Clone and enter the project
```powershell
git clone <your-repo-url>
cd Aven-AI
```

### 2. Backend setup
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
# Edit .env with your API keys
```

### 3. Frontend setup
```powershell
cd frontend
npm install
copy .env.example .env
# Edit .env if needed
```

### 4. Database setup (Supabase)
1. Create a project at https://supabase.com
2. Go to Settings → API to get your keys
3. Run the migrations in Supabase SQL Editor (see `backend/migrations/`)

### 5. Run the application
```powershell
# Terminal 1 - Backend
cd backend
.\.venv\Scripts\Activate.ps1
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000

# Terminal 2 - Frontend
cd frontend
npm run dev
```

Open http://localhost:5173 in your browser.

## Environment Variables

See `.env.example` for all required variables. Key variables:

| Variable | Description |
|----------|-------------|
| `GEMINI_API_KEY` | Your Google AI Studio API key |
| `GEMINI_MODEL` | Model to use (default: `gemini-4-hydrogen`) |
| `DATABASE_URL` | PostgreSQL connection string |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_ANON_KEY` | Supabase anonymous key |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key |
| `JWT_SECRET` | Secret for JWT tokens |

## Project Structure

```
aven/
├── frontend/
│   ├── src/
│   │   ├── components/     # Reusable UI components
│   │   ├── features/       # Feature-specific components
│   │   ├── hooks/          # Custom React hooks
│   │   ├── lib/            # Utilities and helpers
│   │   ├── pages/          # Page components
│   │   ├── services/       # API services
│   │   ├── styles/         # Global styles
│   │   └── types/          # TypeScript types
│   ├── public/
│   └── package.json
│
├── backend/
│   ├── app/
│   │   ├── api/            # API routes
│   │   ├── core/           # Core configuration
│   │   ├── models/         # Database models
│   │   ├── providers/      # AI provider adapters
│   │   ├── repositories/   # Data access layer
│   │   ├── schemas/        # Pydantic schemas
│   │   ├── services/       # Business logic
│   │   └── main.py         # FastAPI app entry
│   ├── tests/
│   ├── requirements.txt
│   └── migrations/
│
├── docs/
│   ├── PROJECT_PLAN.md
│   ├── ARCHITECTURE.md
│   ├── TECH_DECISIONS.md
│   ├── CHECKPOINT_LOG.md
│   ├── API.md
│   ├── TESTING.md
│   └── DEPLOYMENT.md
│
├── .env.example
├── .gitignore
└── README.md
```

## Development

### Running tests
```powershell
# Backend tests
cd backend
pytest

# Frontend tests
cd frontend
npm test
```

### Linting
```powershell
# Backend
cd backend
ruff check .
ruff format .

# Frontend
cd frontend
npm run lint
npm run format
```

## Free Tier Limitations

### Google Gemini API (Free Tier)
- **Model**: `gemini-4-hydrogen` (or `gemini-3.8-flash`, `gemini-3.5-flash-lite`)
- **Cost**: Free input/output tokens
- **Rate limits**: 
  - 15 RPM (requests per minute)
  - 1,500 RPD (requests per day)
  - 1M tokens per minute
- **Context**: 1M tokens
- **Data usage**: Content may be used to improve Google products
- **No**: Context caching, Grounding with Google Search, Batched API

### Supabase (Free Tier)
- **Database**: 500 MB PostgreSQL
- **Auth**: Unlimited users
- **Bandwidth**: 2 GB/month
- **Storage**: 1 GB file storage

## Documentation

- [Project Plan](docs/PROJECT_PLAN.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Technical Decisions](docs/TECH_DECISIONS.md)
- [Checkpoint Log](docs/CHECKPOINT_LOG.md)
- [API Reference](docs/API.md)
- [Testing](docs/TESTING.md)
- [Deployment](docs/DEPLOYMENT.md)

## Checkpoint Progress

- [x] **Checkpoint 0** - Project discovery and engineering plan
- [ ] **Checkpoint 1** - Repository and application skeleton
- [ ] **Checkpoint 2** - Visual design system and responsive interface
- [ ] **Checkpoint 3** - First working AI integration
- [ ] **Checkpoint 4** - Streaming chat
- [ ] **Checkpoint 5** - Conversation context and message management
- [ ] **Checkpoint 6** - Database and persistence
- [ ] **Checkpoint 7** - Authentication and user isolation
- [ ] **Checkpoint 8** - Chat experience refinement
- [ ] **Checkpoint 9** - Reliability, security, and usage controls
- [ ] **Checkpoint 10** - Testing and AI evaluation
- [ ] **Checkpoint 11** - Retrieval and document capabilities
- [ ] **Checkpoint 12** - Optional tools and advanced features
- [ ] **Checkpoint 13** - Deployment and public beta readiness

## License

MIT License - see LICENSE file for details.