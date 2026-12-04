"""Action generation: open actions, missing documentation and prioritised next steps.

1. Claude proposes an action plan from the case context (each item marked
   ``documented`` vs ``suggestion`` and cited).
2. Deterministic post-processing:
   * citations verified, confidence adjusted;
   * every document/action that NAV *explicitly requested* is guaranteed to
     appear, even if the model left it out (safety net);
   * actions ranked by deadline urgency, then priority, then documented-before-suggested.
"""

from __future__ import annotations

import hashlib
from datetime import date

from services.core.citations import DocumentText, finalise_confidence, normalise, resolve_refs, verify
from services.core.llm import ClaudeClient
from services.core.prompts import load_prompt, system_prompt
from services.core.schemas import (
    Action,
    Confidence,
    LLMActionPlan,
    LLMDocumentExtraction,
    MissingDocument,
    NextStep,
)
from services.deadline_detector import urgency

PRIORITY_ORDER = {"high": 0, "medium": 1, "low": 2}
URGENCY_ORDER = {"overdue": 0, "urgent": 1, "soon": 2, "later": 3, "unknown": 4}


def _key(*parts: str) -> str:
    return hashlib.sha1("|".join(parts).encode()).hexdigest()[:12]


def _similar(a: str, b: str) -> bool:
    na, nb = normalise(a), normalise(b)
    if not na or not nb:
        return False
    if na in nb or nb in na:
        return True
    wa, wb = set(na.split()), set(nb.split())
    return len(wa & wb) / max(1, min(len(wa), len(wb))) >= 0.6


def generate_plan(
    client: ClaudeClient, *, domain: str, language: str, reference_date: str, case_context: str
) -> tuple[LLMActionPlan, dict[str, str]]:
    system = system_prompt(domain, language)
    task = load_prompt(domain, "action_plan")
    user = task.render(reference_date=reference_date, case_context=case_context)
    plan = client.structured(system=system.text, user_content=user, output_model=LLMActionPlan)
    return plan, {"action_plan": task.version}


def finalise_plan(
    plan: LLMActionPlan,
    *,
    docs_by_index: dict[int, DocumentText],
    extractions: list[tuple[DocumentText, LLMDocumentExtraction]],
    reference: date,
    done_keys: set[str],
) -> tuple[list[Action], list[MissingDocument], list[NextStep]]:
    # --- missing documents -------------------------------------------------
    missing: list[MissingDocument] = []
    for m in plan.missing_documents:
        sources = resolve_refs(docs_by_index, m.sources)
        basis = "documented" if m.requested_by_nav else "suggestion"
        missing.append(MissingDocument(
            key=_key("missing", normalise(m.name)),
            name=m.name, why_needed=m.why_needed, requested_by_nav=m.requested_by_nav,
            deadline_date=m.deadline_date, basis=basis,
            confidence=finalise_confidence(m.confidence, basis, sources), sources=sources,
        ))

    # Safety net: explicit requests from documents that the plan did not cover.
    for doc, ex in extractions:
        for rd in ex.requested_documents:
            if any(_similar(rd.name, m.name) for m in missing):
                continue
            src = verify(doc, rd.source.page, rd.source.quote)
            missing.append(MissingDocument(
                key=_key("missing", normalise(rd.name)),
                name=rd.name, why_needed=rd.description or "Etterspurt i dokumentet.",
                requested_by_nav=True, deadline_date=rd.deadline_date, basis="documented",
                confidence=finalise_confidence(rd.confidence, "documented", [src]), sources=[src],
            ))

    # --- actions -----------------------------------------------------------
    actions: list[Action] = []
    for a in plan.open_actions:
        sources = resolve_refs(docs_by_index, a.sources)
        actions.append(Action(
            key=_key("action", normalise(a.title)),
            title=a.title, description=a.description, priority=a.priority, priority_rank=0,
            deadline_date=a.deadline_date, basis=a.basis,
            confidence=finalise_confidence(a.confidence, a.basis, sources), sources=sources,
        ))

    for doc, ex in extractions:
        for ra in ex.requested_actions:
            if any(_similar(ra.description, a.title) or _similar(ra.description, a.description) for a in actions):
                continue
            src = verify(doc, ra.source.page, ra.source.quote)
            actions.append(Action(
                key=_key("action", normalise(ra.description)),
                title=ra.description, description="Etterspurt i dokumentet.", priority="high", priority_rank=0,
                deadline_date=ra.deadline_date, basis="documented",
                confidence=finalise_confidence(ra.confidence, "documented", [src]), sources=[src],
            ))

    def sort_key(a: Action) -> tuple:
        _, urg = urgency(a.deadline_date, reference)
        return (URGENCY_ORDER[urg], PRIORITY_ORDER[a.priority], a.basis != "documented", a.deadline_date or "9999")

    actions.sort(key=sort_key)
    for rank, a in enumerate(actions, start=1):
        a.priority_rank = rank
        a.done = a.key in done_keys

    # --- next steps --------------------------------------------------------
    steps: list[NextStep] = []
    for order, s in enumerate(plan.next_steps[:6], start=1):
        sources = resolve_refs(docs_by_index, s.sources)
        steps.append(NextStep(
            key=_key("step", normalise(s.title)), order=order, title=s.title, rationale=s.rationale,
            basis=s.basis, confidence=finalise_confidence(s.confidence, s.basis, sources), sources=sources,
        ))

    return actions, missing, steps


__all__ = ["generate_plan", "finalise_plan", "Confidence"]
