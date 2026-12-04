"""Deadline detection.

Two independent detectors are combined:

1. AI: deadlines Claude extracted per document (with page + quote).
2. Rules: regex scan of the redacted text for Norwegian dates near deadline words
   ("frist", "innen", "senest" ...). This is a safety net - a deadline the AI
   missed is still surfaced (marked low confidence, "detected by rule").

Agreement between the two raises the item to ``detected_by="ai+rule"``.
Nothing here *invents* a deadline: every result points to text in a document.
"""

from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass
from datetime import date

from services.core.citations import DocumentText, finalise_confidence, normalise, verify
from services.core.schemas import CONFIDENCE_ORDER, Confidence, Deadline, LLMDeadline

MONTHS = {
    "januar": 1, "jan": 1, "februar": 2, "feb": 2, "mars": 3, "mar": 3, "april": 4, "apr": 4,
    "mai": 5, "juni": 6, "jun": 6, "juli": 7, "jul": 7, "august": 8, "aug": 8,
    "september": 9, "sep": 9, "sept": 9, "oktober": 10, "okt": 10, "november": 11, "nov": 11,
    "desember": 12, "des": 12,
}

_MONTH_ALT = "|".join(sorted(MONTHS, key=len, reverse=True))
DATE_PATTERNS = [
    re.compile(rf"\b(?P<d>\d{{1,2}})\.?\s+(?P<m>{_MONTH_ALT})\.?\s+(?P<y>\d{{4}})\b", re.IGNORECASE),
    re.compile(r"\b(?P<d>\d{1,2})\.(?P<mn>\d{1,2})\.(?P<y>\d{4}|\d{2})\b"),
    re.compile(r"\b(?P<y>\d{4})-(?P<mn>\d{2})-(?P<d>\d{2})\b"),
]
DEADLINE_WORDS = re.compile(
    r"\b(frist(?:en)?|svarfrist|klagefrist|innen|senest|seinast|før|må\s+være\s+mottatt|deadline|no\s+later\s+than)\b",
    re.IGNORECASE,
)
LOOKBEHIND_CHARS = 90


@dataclass
class RuleHit:
    date: str
    snippet: str
    page: int
    document_id: str


def _to_iso(match: re.Match[str]) -> str | None:
    gd = match.groupdict()
    try:
        day = int(gd["d"])
        month = MONTHS[gd["m"].lower().rstrip(".")] if gd.get("m") else int(gd["mn"])
        year = int(gd["y"])
        if year < 100:
            year += 2000
        return date(year, month, day).isoformat()
    except (ValueError, KeyError, TypeError):
        return None


def scan_text(doc: DocumentText) -> list[RuleHit]:
    hits: list[RuleHit] = []
    for page_no, text in enumerate(doc.pages, start=1):
        for pattern in DATE_PATTERNS:
            for m in pattern.finditer(text):
                before = text[max(0, m.start() - LOOKBEHIND_CHARS): m.start()]
                # Only the current sentence counts.
                before = re.split(r"[.!?]\s|\n\n", before)[-1]
                if not DEADLINE_WORDS.search(before):
                    continue
                iso = _to_iso(m)
                if not iso:
                    continue
                start = max(0, m.start() - len(before))
                snippet = re.sub(r"\s+", " ", text[start: m.end()]).strip()
                hits.append(RuleHit(date=iso, snippet=snippet, page=page_no, document_id=doc.document_id))
    return hits


def _key(*parts: str) -> str:
    return hashlib.sha1("|".join(parts).encode()).hexdigest()[:12]


def urgency(iso: str | None, reference: date) -> tuple[int | None, str]:
    if not iso:
        return None, "unknown"
    try:
        days = (date.fromisoformat(iso) - reference).days
    except ValueError:
        return None, "unknown"
    if days < 0:
        return days, "overdue"
    if days <= 7:
        return days, "urgent"
    if days <= 30:
        return days, "soon"
    return days, "later"


def detect_deadlines(
    ai_deadlines: list[tuple[DocumentText, LLMDeadline]],
    documents: list[DocumentText],
    reference: date,
) -> list[Deadline]:
    results: list[Deadline] = []

    for doc, d in ai_deadlines:
        source = verify(doc, d.source.page, d.source.quote)
        days, urg = urgency(d.date, reference)
        results.append(Deadline(
            key=_key("deadline", d.date or "", normalise(d.description)),
            date=d.date,
            description=d.description,
            consequence=d.consequence,
            is_estimated=d.is_estimated,
            relative_description=d.relative_description,
            days_remaining=days,
            urgency=urg,
            detected_by="ai",
            basis="documented",
            confidence=finalise_confidence(d.confidence, "documented", [source]),
            sources=[source],
        ))

    for doc in documents:
        for hit in scan_text(doc):
            match = next(
                (r for r in results if r.date == hit.date and any(s.document_id == hit.document_id for s in r.sources)),
                None,
            )
            if match:
                match.detected_by = "ai+rule"
                if CONFIDENCE_ORDER[match.confidence] < CONFIDENCE_ORDER[Confidence.medium]:
                    match.confidence = Confidence.medium
                continue
            if any(r.date == hit.date and r.detected_by == "rule" for r in results):
                continue
            days, urg = urgency(hit.date, reference)
            results.append(Deadline(
                key=_key("deadline-rule", hit.date, hit.document_id),
                date=hit.date,
                description=f"Mulig frist funnet i teksten: «{hit.snippet}»",
                days_remaining=days,
                urgency=urg,
                detected_by="rule",
                basis="documented",
                confidence=Confidence.low,
                sources=[verify(doc, hit.page, hit.snippet)],
            ))

    # De-duplicate AI deadlines that point at the same date and nearly the same text.
    deduped: dict[tuple[str | None, str], Deadline] = {}
    for r in results:
        k = (r.date, normalise(r.description)[:60])
        if k not in deduped or CONFIDENCE_ORDER[r.confidence] > CONFIDENCE_ORDER[deduped[k].confidence]:
            deduped[k] = r

    return sorted(deduped.values(), key=lambda r: (r.date is None, r.date or ""))
