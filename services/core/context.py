"""Builds the case-level context sent to Claude for summary and action planning."""

from __future__ import annotations

import json
import os
from dataclasses import dataclass

from services.document_parser import render_for_llm

from .citations import DocumentText
from .schemas import LLMDocumentExtraction


@dataclass
class AnalysedDocument:
    index: int  # 1-based, used as [D{index}] in prompts
    text: DocumentText
    extraction: LLMDocumentExtraction


def build_case_context(docs: list[AnalysedDocument], deadlines_json: list[dict], reference_date: str) -> str:
    """Per-document structured extractions + (when it fits) the full redacted text.

    Including the full text lets the case-level calls quote precisely; for very
    large cases we fall back to the extractions only.
    """
    limit = int(os.getenv("CASE_CONTEXT_FULLTEXT_CHAR_LIMIT", "250000"))
    total_chars = sum(sum(len(p) for p in d.text.pages) for d in docs)

    parts = [f"Dagens dato (referansedato): {reference_date}", f"Antall dokumenter: {len(docs)}", ""]
    parts.append("<extractions>")
    for d in docs:
        payload = d.extraction.model_dump(mode="json")
        parts.append(f'<extraction document_index="{d.index}" label="[D{d.index}]" name="{d.text.document_name}">')
        parts.append(json.dumps(payload, ensure_ascii=False))
        parts.append("</extraction>")
    parts.append("</extractions>")

    parts.append("<detected_deadlines>")
    parts.append(json.dumps(deadlines_json, ensure_ascii=False))
    parts.append("</detected_deadlines>")

    if total_chars <= limit:
        parts.append("<documents>")
        for d in docs:
            parts.append(render_for_llm(d.index, d.text.document_name, d.text.pages))
        parts.append("</documents>")
    else:
        parts.append("(Full text omitted because the case is large; rely on the extractions and their quotes.)")
    return "\n".join(parts)
