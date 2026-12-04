"""Citation verification.

Every quote Claude returns is checked against the text KlarNAV actually extracted.
A quote that cannot be found is kept (so the user can see it) but marked
``verified=False`` and the item's confidence is downgraded one step.
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass

from .schemas import Confidence, SourceCitation, downgrade


def normalise(text: str) -> str:
    text = unicodedata.normalize("NFKC", text).lower()
    text = text.replace("­", "")  # soft hyphen
    text = re.sub(r"-\s*\n\s*", "", text)  # words hyphenated across lines
    text = re.sub(r"[\"'«»“”‘’`]", "", text)
    text = re.sub(r"\s+", " ", text)
    return text.strip(" .,:;")


@dataclass
class DocumentText:
    document_id: str
    document_name: str
    pages: list[str]  # index 0 = page 1

    def __post_init__(self) -> None:
        self._norm_pages = [normalise(p) for p in self.pages]
        self._norm_all = " ".join(self._norm_pages)

    def find(self, quote: str, page: int | None) -> tuple[bool, int | None]:
        """Return (found, page_where_found). Prefers the claimed page."""
        q = normalise(quote)
        if len(q) < 4:
            return False, page
        # Allow the model to elide the middle of a long quote with "..."
        parts = [p.strip() for p in re.split(r"\.\.\.|…", q) if len(p.strip()) >= 4] or [q]
        if page is not None and 1 <= page <= len(self._norm_pages):
            if all(p in self._norm_pages[page - 1] for p in parts):
                return True, page
        for idx, text in enumerate(self._norm_pages, start=1):
            if all(p in text for p in parts):
                return True, idx
        if all(p in self._norm_all for p in parts):  # quote spans a page break
            return True, page
        return False, page


def verify(doc: DocumentText, page: int, quote: str) -> SourceCitation:
    found, real_page = doc.find(quote, page)
    return SourceCitation(
        document_id=doc.document_id,
        document_name=doc.document_name,
        page=real_page or page,
        quote=quote.strip(),
        verified=found,
    )


def adjust_confidence(confidence: Confidence, sources: list[SourceCitation]) -> Confidence:
    """Downgrade when there is no source at all or any source is unverified."""
    if not sources or not all(s.verified for s in sources):
        return downgrade(confidence)
    return confidence


def resolve_refs(docs_by_index: dict[int, DocumentText], refs) -> list[SourceCitation]:
    """Map case-level ``LLMSourceRef`` objects (document_index, page, quote) to verified citations.

    References to unknown document indexes are dropped - they cannot be shown to the user.
    """
    out: list[SourceCitation] = []
    seen: set[tuple[str, str]] = set()
    for ref in refs:
        doc = docs_by_index.get(ref.document_index)
        if doc is None:
            continue
        cite = verify(doc, ref.page, ref.quote)
        key = (cite.document_id, normalise(cite.quote))
        if key not in seen:
            seen.add(key)
            out.append(cite)
    return out


def finalise_confidence(confidence: Confidence, basis: str, sources: list[SourceCitation]) -> Confidence:
    """Documented items must be backed by verified quotes; suggestions only lose
    confidence when a source they do cite cannot be verified."""
    if basis == "documented":
        return adjust_confidence(confidence, sources)
    if sources and not all(s.verified for s in sources):
        return downgrade(confidence)
    return confidence
