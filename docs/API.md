# KlarNAV API specification (v0.1)

Base URL: `http://localhost:8000`. Interactive OpenAPI docs are at `/docs` and the schema is at `/openapi.json`.

## Authentication: anonymous owner token

The MVP has no user accounts. Every request except `/api/health` must include this header:

```
X-Owner-Token: <32–128 chars [A-Za-z0-9_-]>
```

The browser generates the token once and keeps it in `localStorage`. The server stores only `sha256(token)`. A case is visible only to the token that created it. Any other token gets **404**, so case ids cannot be probed.

## Errors

| Status | Meaning |
|---|---|
| 400 | Validation error (no consent, too many files, unsupported domain) |
| 401 | Missing or invalid `X-Owner-Token` |
| 404 | Case/document not found (or not yours) |
| 409 | The case is being analysed; try again when it is done |
| 422 | None of the uploaded files could be read: `detail = {message, rejected: [{filename, reason}]}` |

Error bodies are `{"detail": "<message>"}` (messages are in Norwegian, ready to show to the user).

## Endpoints

### `GET /api/health`
`200 {"status": "ok"}` (also checks the database).

### `POST /api/cases`: create a case from PDFs
`multipart/form-data`

| Field | Type | Notes |
|---|---|---|
| `files` | file[] (PDF) | 1–10 files, ≤ 20 MB each |
| `consent` | bool | must be `true` |
| `language` | `nb` \| `nn` \| `en` | output language, default `nb` |
| `domain` | string | default `nav` (future: `helfo`, `skatteetaten`, …) |

Files are parsed synchronously (text layer, OCR, redaction). Analysis then starts in the background.

`202`:
```json
{
  "case": { "id": "…", "status": "processing", "title": null, "domain": "nav", "language": "nb",
            "error_message": null, "document_count": 2, "created_at": "…", "updated_at": "…", "expires_at": "…" },
  "accepted": [ { "id": "…", "filename": "vedtak.pdf", "page_count": 3, "size_bytes": 81234, "used_ocr": false,
                  "redactions": {"national_id": 1}, "parse_warnings": [], "position": 1, "created_at": "…" } ],
  "rejected": [ { "filename": "bilde.pdf", "reason": "Fant ingen lesbar tekst i dokumentet." } ]
}
```

### `GET /api/cases`
`200 CaseOut[]`: the caller's cases, newest first.

### `GET /api/cases/{case_id}`
`200 CaseDetail` = `CaseOut` + `documents: DocumentOut[]` + `analysis` (latest run metadata) + `dashboard` (latest **successful** analysis, or `null`).

Poll this endpoint every ~3 s while `status == "processing"`.

`dashboard` shape (see `services/core/schemas.py::Dashboard`):

```jsonc
{
  "generated_at": "2026-12-04T10:00:00Z", "reference_date": "2026-12-04", "language": "nb",
  "model": "claude-opus-5-5", "prompt_versions": {"system": "nav-system-1.0", "...": "..."},
  "case_summary": "Du har søkt om AAP …",
  "primary_case_type": "Arbeidsavklaringspenger (AAP)", "primary_case_type_confidence": "high",
  "status": { "code": "documentation_requested", "label": "Venter på dokumentasjon fra deg",
              "explanation": "…", "confidence": "high", "sources": [SourceCitation] },
  "deadlines": [ { "key": "…", "date": "2027-01-14", "description": "Send spesialisterklæring",
                   "consequence": "Behandlingen kan bli forsinket", "is_estimated": false,
                   "relative_description": null, "days_remaining": 41, "urgency": "later",
                   "detected_by": "ai+rule", "basis": "documented", "confidence": "high", "sources": [] } ],
  "timeline": [ { "key": "…", "date": "2026-12-01", "title": "…", "kind": "document|event|decision|deadline",
                  "event_type": "…", "is_future": false, "basis": "documented", "confidence": "high", "sources": [] } ],
  "open_actions": [ { "key": "…", "title": "Skaff spesialisterklæring", "description": "…", "priority": "high",
                      "priority_rank": 1, "deadline_date": "2027-01-14", "basis": "documented",
                      "confidence": "high", "sources": [], "done": false } ],
  "missing_documents": [ { "key": "…", "name": "Spesialisterklæring", "why_needed": "…", "requested_by_nav": true,
                           "deadline_date": "2027-01-14", "basis": "documented", "confidence": "high", "sources": [] } ],
  "next_steps": [ { "key": "…", "order": 1, "title": "…", "rationale": "…", "basis": "suggestion",
                    "confidence": "medium", "sources": [] } ],
  "risks": [ { "key": "…", "title": "…", "description": "…", "severity": "high", "basis": "documented",
               "confidence": "high", "sources": [] } ],
  "questions_to_ask_nav": ["…"], "limitations": ["…"],
  "documents": [ { "document_id": "…", "document_name": "brev.pdf", "document_type": "request_for_information",
                   "title": "…", "document_date": "2026-12-01", "summary": "…", "decision_outcome": null } ],
  "disclaimer": "KlarNAV gir oversikt, ikke juridisk rådgivning …"
}
```

`SourceCitation = { document_id, document_name, page, quote, verified }`

Enumerations:
- `confidence`: `high | medium | low`
- `basis`: `documented | suggestion`
- `urgency`: `overdue | urgent (≤7d) | soon (≤30d) | later | unknown`
- `status.code`: `application_under_review | documentation_requested | benefit_approved | benefit_partially_approved | benefit_denied | benefit_stopped | appeal_deadline_approaching | appeal_under_review | unclear`

### `POST /api/cases/{case_id}/documents`: add letters
`multipart/form-data` with `files`. Returns `202 UploadResult` and re-analyses the case. Extractions of existing documents are reused from the cache. Returns `409` while the case is processing.

### `POST /api/cases/{case_id}/analyze`: re-run the analysis
`202 CaseOut`. Returns `409` while the case is processing.

### `GET /api/cases/{case_id}/documents/{document_id}`: redacted text
`200 { id, filename, pages: [{ number, text, ocr }] }`. The source viewer uses this endpoint.

### `DELETE /api/cases/{case_id}/documents/{document_id}`
`204`. Re-analyses the case if any documents remain.

### `PATCH /api/cases/{case_id}/actions/{action_key}`
Body `{ "done": true }` → `200 { action_key, done }`. The state survives re-analysis as long as the action keeps its key.

### `DELETE /api/cases/{case_id}`
`204`. Permanently deletes the case, documents, extractions, analyses and action states. The audit log keeps only the event name.
