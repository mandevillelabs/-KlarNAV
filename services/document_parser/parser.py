"""PDF -> per-page text, with OCR fallback for scanned pages and PII redaction.

* Text layer is read with PyMuPDF.
* A page whose text layer is (nearly) empty is rendered to an image and OCR'd with
  Tesseract (``nor+eng``). OCR runs locally - page images never leave the server.
* National identity numbers (fødselsnummer / D-nummer, 11 digits) and bank account
  numbers are masked *before* text is stored or sent to the AI.
"""

from __future__ import annotations

import io
import logging
import os
import re
from dataclasses import dataclass, field

log = logging.getLogger(__name__)

MIN_TEXT_CHARS_PER_PAGE = 40
OCR_DPI = 300


class ParseError(ValueError):
    pass


@dataclass
class ParsedPage:
    number: int
    text: str
    ocr: bool
    ocr_confidence: float | None = None  # mean Tesseract word confidence 0-100


@dataclass
class ParsedDocument:
    pages: list[ParsedPage]
    page_count: int
    used_ocr: bool
    redactions: dict[str, int] = field(default_factory=dict)
    warnings: list[str] = field(default_factory=list)

    @property
    def text_pages(self) -> list[str]:
        return [p.text for p in self.pages]

    @property
    def char_count(self) -> int:
        return sum(len(p.text) for p in self.pages)


# --- redaction -------------------------------------------------------------

_FNR_RE = re.compile(r"(?<!\d)(\d{6})[ .]?(\d{5})(?!\d)")
_ACCOUNT_RE = re.compile(r"(?<!\d)\d{4}[ .]\d{2}[ .]\d{5}(?!\d)")


def _valid_fnr(digits: str) -> bool:
    """Modulo-11 check used by Norwegian fødselsnummer and D-nummer."""
    if len(digits) != 11 or not digits.isdigit():
        return False
    d = [int(c) for c in digits]
    w1 = [3, 7, 6, 1, 8, 9, 4, 5, 2]
    w2 = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2]
    k1 = 11 - sum(a * b for a, b in zip(w1, d[:9])) % 11
    k1 = 0 if k1 == 11 else k1
    k2 = 11 - sum(a * b for a, b in zip(w2, d[:10])) % 11
    k2 = 0 if k2 == 11 else k2
    return k1 == d[9] and k2 == d[10]


def redact(text: str) -> tuple[str, dict[str, int]]:
    counts = {"national_id": 0, "bank_account": 0}

    def fnr(m: re.Match[str]) -> str:
        if _valid_fnr(m.group(1) + m.group(2)):
            counts["national_id"] += 1
            return "[FØDSELSNUMMER FJERNET]"
        return m.group(0)

    def acct(m: re.Match[str]) -> str:
        counts["bank_account"] += 1
        return "[KONTONUMMER FJERNET]"

    text = _FNR_RE.sub(fnr, text)
    text = _ACCOUNT_RE.sub(acct, text)
    return text, {k: v for k, v in counts.items() if v}


# --- extraction --------------------------------------------------------------


def _clean(text: str) -> str:
    text = text.replace("\r", "")
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def _ocr_page(page, lang: str) -> tuple[str, float | None]:
    try:
        import pytesseract
        from PIL import Image
    except ImportError as e:  # pragma: no cover - dependency missing
        raise ParseError("OCR dependencies are not installed (pytesseract, Pillow).") from e

    pix = page.get_pixmap(dpi=OCR_DPI)
    image = Image.open(io.BytesIO(pix.tobytes("png")))
    data = pytesseract.image_to_data(image, lang=lang, output_type=pytesseract.Output.DICT)
    confs = [float(c) for c, w in zip(data["conf"], data["text"]) if w.strip() and float(c) >= 0]
    text = pytesseract.image_to_string(image, lang=lang)
    return text, (sum(confs) / len(confs) if confs else None)


def parse_pdf(data: bytes, *, max_pages: int | None = None, ocr_enabled: bool | None = None) -> ParsedDocument:
    """Extract redacted text from a PDF. Raises ``ParseError`` on invalid input."""
    import pymupdf as fitz  # PyMuPDF (>=1.24 module name)

    if not data.startswith(b"%PDF"):
        raise ParseError("Filen er ikke en gyldig PDF.")

    max_pages = max_pages or int(os.getenv("MAX_PAGES_PER_DOCUMENT", "60"))
    if ocr_enabled is None:
        ocr_enabled = os.getenv("OCR_ENABLED", "true").lower() == "true"
    ocr_lang = os.getenv("OCR_LANG", "nor+eng")

    try:
        doc = fitz.open(stream=data, filetype="pdf")
    except Exception as e:  # noqa: BLE001 - PyMuPDF raises many types
        raise ParseError("PDF-filen kunne ikke åpnes.") from e

    if doc.needs_pass:
        raise ParseError("PDF-filen er passordbeskyttet.")

    warnings: list[str] = []
    if doc.page_count > max_pages:
        warnings.append(f"Bare de første {max_pages} av {doc.page_count} sidene ble lest.")

    pages: list[ParsedPage] = []
    redactions: dict[str, int] = {}
    used_ocr = False

    for index in range(min(doc.page_count, max_pages)):
        page = doc.load_page(index)
        text = _clean(page.get_text("text", sort=True))
        ocr, ocr_conf = False, None
        if len(text) < MIN_TEXT_CHARS_PER_PAGE and ocr_enabled:
            try:
                ocr_text, ocr_conf = _ocr_page(page, ocr_lang)
                ocr_text = _clean(ocr_text)
                if len(ocr_text) > len(text):
                    text, ocr, used_ocr = ocr_text, True, True
                    if ocr_conf is not None and ocr_conf < 60:
                        warnings.append(f"Side {index + 1}: lav OCR-kvalitet - teksten kan inneholde feil.")
            except Exception as e:  # noqa: BLE001
                log.warning("OCR failed on page %s: %s", index + 1, e)
                warnings.append(f"Side {index + 1}: OCR feilet.")
        text, counts = redact(text)
        for k, v in counts.items():
            redactions[k] = redactions.get(k, 0) + v
        pages.append(ParsedPage(number=index + 1, text=text, ocr=ocr, ocr_confidence=ocr_conf))

    page_count = doc.page_count
    doc.close()

    if not any(p.text for p in pages):
        raise ParseError("Fant ingen lesbar tekst i dokumentet.")

    return ParsedDocument(pages=pages, page_count=page_count, used_ocr=used_ocr, redactions=redactions, warnings=warnings)


def render_for_llm(document_index: int, name: str, pages: list[str]) -> str:
    """Format a document's pages with explicit markers so Claude can cite pages."""
    parts = [f'<document index="{document_index}" name="{name}">']
    for number, text in enumerate(pages, start=1):
        parts.append(f"=== Side {number} ===\n{text}")
    parts.append("</document>")
    return "\n".join(parts)
