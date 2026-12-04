"""Deterministic timeline construction from per-document extractions and deadlines.

No AI call: the timeline is a sorted, de-duplicated merge of
* each document (dated by its document date),
* events stated in documents,
* decisions,
* deadlines (marked as future when after the reference date).
"""

from __future__ import annotations

import hashlib
from datetime import date

from services.core.citations import DocumentText, finalise_confidence, normalise, verify
from services.core.schemas import Confidence, Deadline, LLMDocumentExtraction, TimelineEntry

DECISION_LABELS = {
    "approved": "Vedtak: innvilget",
    "partially_approved": "Vedtak: delvis innvilget",
    "denied": "Vedtak: avslag",
    "rejected_formal": "Vedtak: avvist",
    "stopped": "Vedtak: stans/opphør",
    "other": "Vedtak",
}


def _key(*parts: str) -> str:
    return hashlib.sha1("|".join(parts).encode()).hexdigest()[:12]


def _is_future(iso: str | None, reference: date) -> bool:
    try:
        return bool(iso) and date.fromisoformat(iso) > reference
    except ValueError:
        return False


def build_timeline(
    documents: list[tuple[DocumentText, LLMDocumentExtraction]],
    deadlines: list[Deadline],
    reference: date,
) -> list[TimelineEntry]:
    entries: list[TimelineEntry] = []

    for doc, ex in documents:
        entries.append(TimelineEntry(
            key=_key("doc", doc.document_id),
            date=ex.document_date,
            title=f"Dokument: {ex.title}" + (f" (fra {ex.sender})" if ex.sender else ""),
            kind="document",
            event_type=ex.document_type,
            confidence=ex.document_type_confidence,
            sources=[],
        ))

        if ex.decision:
            src = verify(doc, ex.decision.source.page, ex.decision.source.quote)
            label = DECISION_LABELS.get(ex.decision.outcome, "Vedtak")
            if ex.decision.benefit:
                label += f" - {ex.decision.benefit}"
            entries.append(TimelineEntry(
                key=_key("decision", doc.document_id),
                date=ex.document_date,
                title=label,
                kind="decision",
                event_type=ex.decision.outcome,
                confidence=finalise_confidence(ex.decision.confidence, "documented", [src]),
                sources=[src],
            ))

        for ev in ex.events:
            src = verify(doc, ev.source.page, ev.source.quote)
            entries.append(TimelineEntry(
                key=_key("event", ev.date or "", normalise(ev.description)),
                date=ev.date,
                title=ev.description,
                kind="event",
                event_type=ev.event_type,
                is_future=_is_future(ev.date, reference),
                confidence=finalise_confidence(ev.confidence, "documented", [src]),
                sources=[src],
            ))

    for dl in deadlines:
        entries.append(TimelineEntry(
            key=_key("deadline", dl.key),
            date=dl.date,
            title=f"Frist: {dl.description}",
            kind="deadline",
            is_future=_is_future(dl.date, reference),
            confidence=dl.confidence,
            sources=dl.sources,
        ))

    # De-duplicate: same date + same normalised title prefix -> keep the most confident.
    order = {Confidence.high: 2, Confidence.medium: 1, Confidence.low: 0}
    unique: dict[tuple[str | None, str], TimelineEntry] = {}
    for e in entries:
        k = (e.date, normalise(e.title)[:50])
        if k not in unique or order[e.confidence] > order[unique[k].confidence]:
            unique[k] = e

    return sorted(unique.values(), key=lambda e: (e.date is None, e.date or "", e.kind != "document"))
