"""Thin wrapper around the Claude API used by every AI-backed service.

Design choices:
* Structured outputs (``output_config.format`` with a JSON Schema generated from
  the Pydantic ``LLM*`` models) so responses are always machine-parseable.
* Server-side refusal fallbacks are on by default (``CLAUDE_FALLBACKS=default``);
  set ``CLAUDE_FALLBACKS=off`` to disable.
* No retries here: the SDK already retries transient errors (``max_retries``).
"""

from __future__ import annotations

import copy
import json
import logging
import os
from dataclasses import dataclass
from typing import Any, TypeVar

import anthropic
from pydantic import BaseModel, ValidationError

log = logging.getLogger(__name__)

T = TypeVar("T", bound=BaseModel)

DEFAULT_MODEL = "claude-opus-5-5"
FALLBACK_BETA = "server-side-fallback-2026-07-01"


class LLMError(RuntimeError):
    """Raised when Claude cannot produce a usable answer."""


@dataclass
class LLMSettings:
    model: str = DEFAULT_MODEL
    effort: str = "high"
    max_tokens: int = 16000
    fallbacks: str = "default"  # "default" | "off"
    timeout_seconds: float = 300.0

    @classmethod
    def from_env(cls) -> "LLMSettings":
        return cls(
            model=os.getenv("CLAUDE_MODEL", DEFAULT_MODEL),
            effort=os.getenv("CLAUDE_EFFORT", "high"),
            max_tokens=int(os.getenv("CLAUDE_MAX_TOKENS", "16000")),
            fallbacks=os.getenv("CLAUDE_FALLBACKS", "default"),
            timeout_seconds=float(os.getenv("CLAUDE_TIMEOUT_SECONDS", "300")),
        )


def strict_json_schema(model: type[BaseModel]) -> dict[str, Any]:
    """Pydantic schema -> schema accepted by structured outputs.

    Adds ``additionalProperties: false`` to every object and strips keywords that
    carry no meaning for generation (titles, defaults).
    """
    schema = copy.deepcopy(model.model_json_schema())

    def walk(node: Any) -> None:
        if isinstance(node, dict):
            node.pop("title", None)
            node.pop("default", None)
            # anyOf[{type: X}, {type: null}] -> type: [X, "null"]  (fewer unions = simpler grammar)
            any_of = node.get("anyOf")
            if (
                isinstance(any_of, list) and len(any_of) == 2
                and {"type": "null"} in any_of
                and all(set(o) <= {"type", "format"} and isinstance(o.get("type"), str) for o in any_of)
            ):
                other = next(o for o in any_of if o != {"type": "null"})
                node.pop("anyOf")
                node["type"] = [other["type"], "null"]
            if node.get("type") == "object" or "properties" in node:
                node["additionalProperties"] = False
                node.setdefault("required", list(node.get("properties", {}).keys()))
            for value in node.values():
                walk(value)
        elif isinstance(node, list):
            for item in node:
                walk(item)

    walk(schema)
    return schema


class ClaudeClient:
    def __init__(self, settings: LLMSettings | None = None, client: anthropic.Anthropic | None = None):
        self.settings = settings or LLMSettings.from_env()
        # Zero-arg client: picks up ANTHROPIC_API_KEY (or an `ant auth login` profile).
        self._client = client or anthropic.Anthropic(timeout=self.settings.timeout_seconds)

    @property
    def model(self) -> str:
        return self.settings.model

    def structured(self, *, system: str, user_content: str, output_model: type[T]) -> T:
        """Send one request and return a validated ``output_model`` instance."""
        params: dict[str, Any] = {
            "model": self.settings.model,
            "max_tokens": self.settings.max_tokens,
            "system": system,
            "messages": [{"role": "user", "content": user_content}],
            "output_config": {
                "effort": self.settings.effort,
                "format": {"type": "json_schema", "schema": strict_json_schema(output_model)},
            },
        }

        try:
            if self.settings.fallbacks != "off":
                response = self._client.beta.messages.create(
                    betas=[FALLBACK_BETA], fallbacks=self.settings.fallbacks, **params
                )
            else:
                response = self._client.messages.create(**params)
        except anthropic.AuthenticationError as e:
            raise LLMError("Claude API authentication failed - check ANTHROPIC_API_KEY.") from e
        except anthropic.RateLimitError as e:
            raise LLMError("Claude API rate limit reached - try again shortly.") from e
        except anthropic.BadRequestError as e:
            raise LLMError(f"Claude API rejected the request: {e.message}") from e
        except anthropic.APIStatusError as e:
            raise LLMError(f"Claude API error ({e.status_code}).") from e
        except anthropic.APIConnectionError as e:
            raise LLMError("Could not reach the Claude API.") from e

        if response.stop_reason == "refusal":
            raise LLMError("Claude declined to analyse this content.")
        if response.stop_reason == "max_tokens":
            raise LLMError("Claude's answer was cut off (max_tokens). Try fewer or shorter documents.")

        text = next((b.text for b in response.content if b.type == "text"), None)
        if not text:
            raise LLMError("Claude returned no text content.")

        usage = getattr(response, "usage", None)
        if usage is not None:
            log.info(
                "claude call model=%s in=%s out=%s schema=%s",
                response.model, usage.input_tokens, usage.output_tokens, output_model.__name__,
            )

        try:
            return output_model.model_validate(json.loads(text))
        except (json.JSONDecodeError, ValidationError) as e:
            raise LLMError(f"Claude returned output that does not match {output_model.__name__}.") from e
