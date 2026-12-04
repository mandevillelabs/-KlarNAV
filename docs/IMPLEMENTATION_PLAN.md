# Implementation plan

## Status of this repository

| Area | State |
|---|---|
| Project structure, Docker, local setup | ✅ in place |
| Database schema | ✅ `database/schema.sql` + SQLAlchemy models |
| Backend API (upload, cases, documents, actions, delete) | ✅ written |
| Services (parser + OCR + redaction, summarizer, deadlines, timeline, actions) | ✅ written |
| Claude prompts (versioned) | ✅ `prompts/nav/` |
| Frontend (upload, case list, dashboard, source viewer, privacy) | ✅ builds (`next build`) |
| Tests | ✅ unit tests + end-to-end pipeline test with a fake Claude client |
| Validated on real NAV letters | ⏳ next step (Milestone 1) |

## Milestones

### M1 – Validate with real letters (week 1–2)
1. Collect 20–30 real, consented and anonymised NAV letters: AAP, sykepenger, uføre, dagpenger; vedtak, forespørsler, kvitteringer; at least 5 scanned.
2. Build a **gold set**: for each letter, the expected deadlines, requested documents, status and decision outcome.
3. Add an eval script that runs the pipeline over the gold set and reports:
   - deadline recall and precision (the most important metric)
   - requested-document recall
   - status accuracy
   - citation verification rate (target ≥ 95 %)
   - count of "forbidden" statements (eligibility claims, legal conclusions). Target 0; check with a rule list plus a separate Claude grading call.
4. Tune the prompts and bump their versions. Tune `CLAUDE_EFFORT`: measure whether `medium` holds quality at lower cost and latency.

### M2 – Usability (week 2–4)
1. Usability tests with 5–8 users, including people with Norwegian as a second language and people with low digital confidence.
2. Accessibility pass (WCAG 2.1 AA): keyboard use, screen reader labels, contrast, focus in the source dialog.
3. Show progress per step during analysis (store the pipeline stage in `case_analyses`).
4. Calendar export (`.ics`) for deadlines. Optional e-mail/SMS reminders, which require collecting contact data, so make them opt-in.

### M3 – Production hardening (week 3–5)
1. Move to Alembic migrations (baseline = `schema.sql`).
2. Queue worker (RQ or Arq on Redis) for `analyze_case`, and run OCR in the worker as well, so uploads return immediately.
3. Rate limiting, structured logging without content, error monitoring.
4. DPA/ZDR with Anthropic, DPIA, privacy notice, pen test.
5. Encrypt the `documents.pages` column (pgcrypto or application-level envelope encryption).

### M4 – Pilot (week 6+)
1. Closed pilot with a partner (for example a union or a municipal NAV-adjacent service).
2. In-app feedback: "Was this correct?" on each item. Store it as labels and feed it into the gold set.
3. Metrics: share of deadlines the user confirms, time to first action, deletion rate.

## Roadmap after the MVP

| Phase | Feature | Design hook already in place |
|---|---|---|
| 2 | Appeal assistance, draft responses | Cited `Dashboard` + `document_extractions` as evidence. A new `services/appeal_assistant` keeps the `basis`/`sources` contract. Drafts are always user-edited, never sent automatically. |
| 2 | Benefit identification | Separate service with a curated rule base and explicit "possible, not confirmed" framing. Never generated freely. |
| 3 | Helfo, Skatteetaten, municipal services | `cases.domain` + `prompts/<domain>/` |
| 4 | Advisor portal; municipality and union licences | `organizations`, `cases.organization_id`. Needs real auth (ID-porten / SSO) and consented case sharing. |

## Known MVP limitations

- Ownership by browser token: clearing browser data loses access. Cases still expire on schedule.
- Uploads are parsed synchronously, so a large scanned PDF can take 30–60 s before the response.
- Action "done" state is keyed by a hash of the action title. If a re-analysis rewords an action, it shows as not done again.
- Redaction covers ID and account numbers only. Names, addresses and health details remain in the text sent to Claude, as disclosed to the user.
- Norwegian is the only UI language. The analysis output can be bokmål, nynorsk or English.
