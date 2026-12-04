# Architecture

## Principles

1. **Simplicity.** There is one API process and one database. Background work uses FastAPI background tasks. The services are plain Python functions with no framework coupling.
2. **Explainability.** Every output item carries `basis`, `confidence` and `sources`. Facts and suggestions are separate in both the data model and the UI.
3. **Privacy by default.** No accounts. ID numbers are redacted before storage or AI calls. Original PDFs are not stored. Cases are deleted automatically.
4. **Determinism where possible.** AI is used only for reading and judgement. Sorting, deduplication, deadline maths, citation checks and the safety nets are ordinary code.

## Processing pipeline (`services/pipeline.py`)

| Step | Module | AI? | What it does |
|---|---|---|---|
| 1 | `document_parser` | No | Reads the PDF text layer with PyMuPDF. Pages with fewer than 40 characters are OCR'd with Tesseract `nor+eng` at 300 dpi. Masks fødselsnummer/D-nummer (mod-11 validated) and account numbers. Runs at upload time so problems are reported immediately. |
| 2 | `summarizer.extract_document` | Claude (one call per doc, in parallel, cached) | Structured extraction: type, dates, events, deadlines, requested actions and documents, decision, uncertainties. Each item has a page and a verbatim quote. |
| 3 | `deadline_detector` | No | Combines AI deadlines with a regex scan for Norwegian dates near deadline words (`frist`, `innen`, `senest`…). Agreement between the two gives `ai+rule`. Rule-only hits are kept at low confidence. Computes `days_remaining` and `urgency` against the reference date. |
| 4 | `timeline_builder` | No | Merges documents, events, decisions and deadlines, removes duplicates and sorts by date. |
| 5a | `summarizer.summarize_case` | Claude | Case summary, current status (fixed set of codes), risks, questions for NAV, limitations. |
| 5b | `action_generator` | Claude + rules | Action plan, missing documents and next steps. Then a **safety net**: every action or document a letter explicitly requested is added if the model left it out. Ranking: deadline urgency, then priority, then documented before suggested. |
| 6 | `core.citations` | No | Every quote is checked against the extracted text (normalised for case, whitespace, guillemets and line-break hyphenation). If the quote is found on another page, the page number is corrected. An unverified quote gets `verified=false` and its confidence drops one level. |

Steps 5a and 5b run in parallel. A case with 3 letters costs 5 Claude calls; adding a 4th letter later costs 3 (1 extraction + 2 case calls).

## Claude integration (`services/core/llm.py`)

- Model `claude-opus-5-5` (configurable) at effort `high`.
- **Structured outputs** (`output_config.format` with a JSON Schema) are generated from the Pydantic `LLM*` models in `services/core/schemas.py`. All fields are required, with nullable types where a field is optional, so the output always validates.
- **Server-side refusal fallback** (`fallbacks: "default"`, beta `server-side-fallback-2026-07-01`). Set `CLAUDE_FALLBACKS=off` to disable it, for example on platforms that don't support it.
- `stop_reason` is checked for `refusal` and `max_tokens`. Typed SDK errors become safe, user-facing messages.
- The document text sent to Claude is redacted. The system prompt tells the model to treat document content as data and never as instructions (prompt-injection defence).

### Prompts (`/prompts/<domain>/`)

| File | Used by | Purpose |
|---|---|---|
| `system.md` | all calls | Role, audience, and the non-negotiable rules: no invented entitlements, no eligibility claims, no legal conclusions, cite everything, separate facts from suggestions, honest confidence, date handling |
| `document_extraction.md` | step 2 | Per-document extraction instructions |
| `case_summary.md` | step 5a | Status codes, summary, risks |
| `action_plan.md` | step 5b | Actions, missing documents, next steps |

Each file starts with `<!-- version: … -->`. Versions are stored with every analysis, and the extraction cache is keyed on them, so changing a prompt automatically invalidates the cached extractions.

## Data model (`database/schema.sql`)

`cases` 1─* `documents` 1─* `document_extractions`, `cases` 1─* `case_analyses` (append-only history, newest ready one is shown), `cases` 1─* `action_states`, plus `audit_events` (content-free) and `organizations` (reserved for Phase 4).

## Privacy and security

| Concern | MVP measure |
|---|---|
| Identity | No accounts. Random browser token; only its SHA-256 hash is stored. |
| Direct identifiers | Fødselsnummer, D-nummer and account numbers are masked before storage and before any AI call. |
| Originals | Not stored (`STORE_ORIGINAL_FILES=false`). |
| Retention | `expires_at` = 30 days. An hourly purge job deletes expired cases and everything linked to them. The user can delete at any time. |
| Third party | Redacted text goes to Anthropic. Explicit consent at upload; explained on `/personvern`. |
| Access control | All queries are scoped by owner hash. Foreign ids return 404. |
| Input | PDF magic-byte check, size, page and file limits, encrypted PDFs rejected, OCR runs locally. |
| Logs | No document text in logs. Audit events hold no content. |

Production hardening is in the implementation plan: rate limiting, encryption at rest, a DPA with Anthropic or a Zero Data Retention (ZDR) agreement, a DPIA, and security headers and CSP.

## Extensibility (future roadmap)

- **Other agencies (Phase 3):** `cases.domain` and `/prompts/<domain>/` are the hooks. Adding `prompts/helfo/` with the same four files enables Helfo with no code changes. Domain-specific status codes can be added to the `StatusCode` literal.
- **Appeal assistance and draft responses (Phase 2):** add a service module (e.g. `services/appeal_assistant/`) that takes the stored `Dashboard` and `document_extractions` as input. The verified citations become the evidence base for drafts, and drafts keep the same `basis`/`sources` contract.
- **Benefit identification (Phase 2):** this needs a curated rule base, not free generation. Keep it as a separate service with its own disclaimers. The MVP system prompt deliberately forbids it.
- **Advisor portal and licences (Phase 4):** `organizations` and `cases.organization_id` already exist. Add real auth (ID-porten/BankID for citizens, SSO for organisations), roles, and a case-sharing table (citizen grants an advisor access).
- **Scale:** `backend/app/analysis.py::analyze_case(case_id)` is the unit of work to move to a queue (RQ, Celery or Arq). The services package needs no changes.
