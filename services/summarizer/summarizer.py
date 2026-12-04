"""AI summarisation.

* ``extract_document`` - one Claude call per document: structured facts, dates,
  deadlines, requests and decision outcome, each with a page + verbatim quote.
* ``summarize_case`` - one Claude call for the whole case: plain-language
  summary, current status, risks and open questions.
"""

from __future__ import annotations

from services.core.citations import DocumentText
from services.core.llm import ClaudeClient
from services.core.prompts import load_prompt, system_prompt
from services.core.schemas import LLMCaseSummary, LLMDocumentExtraction
from services.document_parser import render_for_llm


def extract_document(
    client: ClaudeClient, *, domain: str, language: str, reference_date: str, index: int, doc: DocumentText
) -> tuple[LLMDocumentExtraction, dict[str, str]]:
    system = system_prompt(domain, language)
    task = load_prompt(domain, "document_extraction")
    user = task.render(
        reference_date=reference_date,
        document=render_for_llm(index, doc.document_name, doc.pages),
    )
    result = client.structured(system=system.text, user_content=user, output_model=LLMDocumentExtraction)
    return result, {"system": system.version, "document_extraction": task.version}


def summarize_case(
    client: ClaudeClient, *, domain: str, language: str, reference_date: str, case_context: str
) -> tuple[LLMCaseSummary, dict[str, str]]:
    system = system_prompt(domain, language)
    task = load_prompt(domain, "case_summary")
    user = task.render(reference_date=reference_date, case_context=case_context)
    result = client.structured(system=system.text, user_content=user, output_model=LLMCaseSummary)
    return result, {"case_summary": task.version}
