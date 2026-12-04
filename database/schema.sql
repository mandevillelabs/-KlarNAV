-- KlarNAV MVP schema (PostgreSQL 15+)
-- Applied automatically by the postgres container on first start
-- (mounted into /docker-entrypoint-initdb.d). The backend's SQLAlchemy models in
-- backend/app/models.py mirror this file; keep them in sync (see docs/IMPLEMENTATION_PLAN.md
-- for the move to Alembic migrations).
--
-- Privacy principles reflected here:
--   * No user accounts / names / e-mails in the MVP. A case belongs to an anonymous
--     browser-held owner token; only its SHA-256 hash is stored.
--   * Only REDACTED text is stored (national ID and account numbers masked).
--     Original PDF bytes are not stored unless STORE_ORIGINAL_FILES=true.
--   * Every case has an expiry (expires_at) and is purged automatically; deleting a
--     case cascades to all its data.

CREATE EXTENSION IF NOT EXISTS pgcrypto;  -- gen_random_uuid()

-- ---------------------------------------------------------------------------
-- Future (Phase 4): organisations for advisor portals, municipality and union
-- licences. Present now so cases can be linked later without a data migration.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS organizations (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name        TEXT NOT NULL,
    kind        TEXT NOT NULL CHECK (kind IN ('municipality', 'union', 'advisor', 'other')),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- cases: one person's matter (e.g. an AAP application)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS cases (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_token_hash  CHAR(64) NOT NULL,               -- sha256(hex) of the browser's owner token
    organization_id   UUID REFERENCES organizations(id) ON DELETE SET NULL,
    domain            TEXT NOT NULL DEFAULT 'nav',      -- nav | helfo | skatteetaten | municipal (future)
    language          TEXT NOT NULL DEFAULT 'nb' CHECK (language IN ('nb', 'nn', 'en')),
    title             TEXT,                             -- derived from analysis, editable later
    status            TEXT NOT NULL DEFAULT 'pending'
                      CHECK (status IN ('pending', 'processing', 'ready', 'failed')),
    error_message     TEXT,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at        TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '30 days')
);
CREATE INDEX IF NOT EXISTS ix_cases_owner ON cases (owner_token_hash, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_cases_expires ON cases (expires_at);

-- ---------------------------------------------------------------------------
-- documents: uploaded PDFs, stored as redacted per-page text
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS documents (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_id          UUID NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
    filename         TEXT NOT NULL,
    sha256           CHAR(64) NOT NULL,                -- of the original bytes (dedupe within a case)
    size_bytes       INTEGER NOT NULL,
    page_count       INTEGER NOT NULL,
    used_ocr         BOOLEAN NOT NULL DEFAULT FALSE,
    pages            JSONB NOT NULL,                   -- [{"number":1,"text":"...","ocr":false,"ocr_confidence":null}]
    redactions       JSONB NOT NULL DEFAULT '{}'::jsonb, -- {"national_id": 2}
    parse_warnings   JSONB NOT NULL DEFAULT '[]'::jsonb,
    original_file    BYTEA,                            -- NULL unless STORE_ORIGINAL_FILES=true
    position         INTEGER NOT NULL,                 -- upload order -> [D1], [D2] ...
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (case_id, sha256)
);
CREATE INDEX IF NOT EXISTS ix_documents_case ON documents (case_id, position);

-- ---------------------------------------------------------------------------
-- document_extractions: cached per-document Claude output.
-- Re-used when a case is re-analysed with the same prompt version, so adding a
-- new letter only costs one extraction call for that letter.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS document_extractions (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id      UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    language         TEXT NOT NULL,
    prompt_version   TEXT NOT NULL,
    model            TEXT NOT NULL,
    result           JSONB NOT NULL,                   -- LLMDocumentExtraction
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (document_id, language, prompt_version, model)
);

-- ---------------------------------------------------------------------------
-- case_analyses: one row per analysis run; the newest 'ready' row is the dashboard.
-- Kept as an append-only history so users (and later advisors) can see how the
-- picture changed as new letters arrived.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS case_analyses (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_id          UUID NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
    status           TEXT NOT NULL CHECK (status IN ('processing', 'ready', 'failed')),
    model            TEXT,
    prompt_versions  JSONB NOT NULL DEFAULT '{}'::jsonb,
    dashboard        JSONB,                            -- services.core.schemas.Dashboard
    error_message    TEXT,
    started_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    finished_at      TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS ix_case_analyses_case ON case_analyses (case_id, started_at DESC);

-- ---------------------------------------------------------------------------
-- action_states: user ticks an action as done; survives re-analysis by action key.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS action_states (
    case_id     UUID NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
    action_key  TEXT NOT NULL,
    done        BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (case_id, action_key)
);

-- ---------------------------------------------------------------------------
-- audit_events: minimal, content-free audit trail (no document text, no PII).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_events (
    id          BIGSERIAL PRIMARY KEY,
    case_id     UUID,                                  -- no FK: survives case deletion as evidence of deletion
    event       TEXT NOT NULL,                         -- case_created | document_added | analysis_started | analysis_ready | analysis_failed | case_deleted | case_expired
    details     JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_audit_case ON audit_events (case_id);
