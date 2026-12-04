# KlarNAV

KlarNAV turns letters and decisions from NAV into a clear case overview. A user uploads PDFs and gets:

1. **Case summary**: plain-language overview of the case
2. **Current status**: e.g. "Venter på dokumentasjon fra deg"
3. **Timeline**: documents, events, decisions and deadlines in date order
4. **Deadlines**: urgency, consequences, and whether a date is estimated
5. **Open actions**: a prioritised checklist the user can tick off
6. **Missing documentation**: what NAV asked for that has not been provided
7. **Next steps and risks**

KlarNAV provides **clarity, not legal advice**. Every item shows:
- 📄 **Fra dokumentet** (documented) or 💡 **KI-forslag** (AI suggestion)
- A **confidence** level (high / medium / low)
- **Sources**: document, page and a verbatim quote, which opens the passage in a viewer

Each quote is checked against the extracted text. If a quote can't be found, it is flagged and its confidence is lowered.

```
┌────────────┐  PDFs  ┌────────────────────────────────────────────────────────────┐
│  Next.js   │ ─────▶ │ FastAPI                                                    │
│  frontend  │ ◀───── │  document_parser ─▶ summarizer.extract (Claude, per doc)   │
└────────────┘  JSON  │      (text/OCR,       ├▶ deadline_detector (AI + rules)    │
                      │       redaction)      ├▶ timeline_builder (deterministic)  │
                      │                       ├▶ summarizer.case  (Claude) ┐ par.  │
                      │                       └▶ action_generator (Claude) ┘       │
                      └───────────────────────────┬────────────────────────────────┘
                                                  ▼
                                             PostgreSQL
```

## Repository layout

```
KlarNAV/
├── frontend/                 Next.js 16 + TypeScript + Tailwind v4
│   ├── app/                  pages: / (upload), /cases, /cases/[id] (dashboard), /personvern
│   ├── components/           dashboard sections, badges, source viewer, file drop
│   └── lib/                  API client, types (mirror of the Dashboard schema), owner token
├── backend/                  FastAPI app (HTTP, persistence, background analysis)
│   ├── app/api/cases.py      REST endpoints
│   ├── app/analysis.py       runs the pipeline for a case and persists the result
│   ├── app/maintenance.py    retention purge and stale-job recovery
│   └── tests/                unit tests + end-to-end pipeline test with a fake Claude
├── services/                 framework-agnostic processing modules
│   ├── core/                 schemas, Claude client, prompt loader, citation verification
│   ├── document_parser/      PDF text, OCR fallback, ID-number redaction
│   ├── summarizer/           per-document extraction and case summary (Claude)
│   ├── deadline_detector/    AI deadlines combined with a Norwegian date and keyword regex scan
│   ├── timeline_builder/     deterministic timeline
│   ├── action_generator/     action plan (Claude) + deterministic safety net and ranking
│   └── pipeline.py           orchestration
├── prompts/nav/              versioned prompts (system, document_extraction, case_summary, action_plan)
├── database/schema.sql       PostgreSQL schema
├── docs/                     API, architecture, deployment, implementation plan
└── docker-compose.yml
```

## Quick start (Docker)

```bash
cp .env.example .env          # set ANTHROPIC_API_KEY
docker compose up --build
```

- Frontend: http://localhost:3000
- API docs (OpenAPI/Swagger): http://localhost:8000/docs

## Local development (without Docker for the app)

Prerequisites: Python 3.12+, Node 22+, PostgreSQL 15+ (or `docker compose up db`), and Tesseract with Norwegian data for OCR:

| OS | Install Tesseract |
|----|-------------------|
| macOS | `brew install tesseract tesseract-lang` |
| Debian/Ubuntu | `apt install tesseract-ocr tesseract-ocr-nor` |
| Windows | Install from https://github.com/UB-Mannheim/tesseract/wiki, tick *Norwegian*, add to `PATH` |

```bash
# 1. Database
docker compose up -d db                       # applies database/schema.sql on first start

# 2. Backend (from repo root)
python -m venv .venv && source .venv/bin/activate     # Windows: .venv\Scripts\activate
pip install -r backend/requirements-dev.txt
cp backend/.env.example backend/.env                  # set ANTHROPIC_API_KEY
cd backend
PYTHONPATH=.. uvicorn app.main:app --reload --port 8000
#   PowerShell: $env:PYTHONPATH=".."; uvicorn app.main:app --reload --port 8000

# 3. Frontend
cd frontend
cp .env.example .env.local
npm install
npm run dev                                           # http://localhost:3000

# Tests (no API key or database needed)
cd backend && PYTHONPATH=.. pytest -q
```

## Configuration

| Variable | Default | Purpose |
|---|---|---|
| `ANTHROPIC_API_KEY` | (none) | Claude API key |
| `CLAUDE_MODEL` | `claude-opus-5-5` | Model used for all analysis calls |
| `CLAUDE_EFFORT` | `high` | `low` / `medium` / `high` / `xhigh` / `max` |
| `CLAUDE_FALLBACKS` | `default` | Server-side refusal fallback (`off` to disable) |
| `DATABASE_URL` | local postgres | SQLAlchemy URL (`postgresql+psycopg://…`) |
| `CORS_ORIGINS` | `http://localhost:3000` | Comma-separated allowed origins |
| `CASE_RETENTION_DAYS` | `30` | Automatic deletion of cases |
| `STORE_ORIGINAL_FILES` | `false` | Store PDF bytes (off by default) |
| `MAX_FILE_SIZE_MB` / `MAX_FILES_PER_UPLOAD` / `MAX_PAGES_PER_DOCUMENT` | 20 / 10 / 60 | Upload limits |
| `OCR_ENABLED` / `OCR_LANG` | `true` / `nor+eng` | OCR for scanned pages |
| `NEXT_PUBLIC_API_URL` (frontend) | `http://localhost:8000` | Backend URL, baked in at build time |

## Further documentation

- [docs/API.md](docs/API.md): API specification
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): modules, AI design, privacy, extensibility
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md): production deployment
- [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md): implementation plan and roadmap
