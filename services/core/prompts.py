"""Prompt loading.

Prompts live as Markdown files in ``/prompts/<domain>/<name>.md`` so they can be
reviewed and versioned independently of code. The first line of each file must be
``<!-- version: X -->``; that version is stored with every analysis for traceability.

``domain`` is the hook for future modules (Helfo, Skatteetaten, municipal services):
add ``/prompts/helfo/...`` with the same file names and set ``case.domain``.
"""

from __future__ import annotations

import os
import re
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

_VERSION_RE = re.compile(r"<!--\s*version:\s*([^\s]+)\s*-->")


def prompts_dir() -> Path:
    env = os.getenv("PROMPTS_DIR")
    if env:
        return Path(env)
    return Path(__file__).resolve().parents[2] / "prompts"


@dataclass(frozen=True)
class Prompt:
    name: str
    version: str
    text: str

    def render(self, **values: str) -> str:
        out = self.text
        for key, value in values.items():
            out = out.replace("{{" + key + "}}", value)
        return out


@lru_cache(maxsize=64)
def load_prompt(domain: str, name: str) -> Prompt:
    path = prompts_dir() / domain / f"{name}.md"
    if not path.exists():
        raise FileNotFoundError(f"Prompt not found: {path}")
    raw = path.read_text(encoding="utf-8")
    m = _VERSION_RE.search(raw.splitlines()[0] if raw else "")
    version = m.group(1) if m else "unversioned"
    body = raw.split("\n", 1)[1] if m else raw
    return Prompt(name=name, version=version, text=body.strip())


def system_prompt(domain: str, language: str) -> Prompt:
    """Shared behaviour rules + domain context, rendered for the output language."""
    base = load_prompt(domain, "system")
    lang = {"nb": "Norwegian Bokmål", "nn": "Norwegian Nynorsk", "en": "English"}.get(language, "Norwegian Bokmål")
    return Prompt(name=base.name, version=base.version, text=base.render(output_language=lang))
