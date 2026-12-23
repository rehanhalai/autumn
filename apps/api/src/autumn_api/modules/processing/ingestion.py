"""Document ingestion (PDF, URL, RAW) and two-phase text cleaning."""

import re
from collections import Counter
from collections.abc import Awaitable, Callable
from typing import Literal

import fitz
import httpx
import trafilatura

SourceType = Literal["pdf", "url", "raw"]

_PAGE_NUMBER_RE = re.compile(
    r"^\s*(?:page\s+\d+(?:\s*(?:of|/)\s*\d+)?|[-\u2013\u2014]\s*\d+\s*[-\u2013\u2014]|\d{1,4}\s*/\s*\d{1,4}|\d{1,4})\s*$",
    re.IGNORECASE,
)
_WATERMARK_RE = re.compile(
    r"^\s*(?:confidential|draft|internal use only|do not distribute|watermark)\s*$",
    re.IGNORECASE,
)
_DISCLAIMER_RE = re.compile(
    r"(?:all rights reserved|terms of service|privacy policy|cookie policy|copyright\s+©?\s*\d{4})",
    re.IGNORECASE,
)
_NAV_LINE_RE = re.compile(
    r"^\s*(?:home|about|contact|login|sign in|sign up|menu|skip to content)"
    r"(?:\s*[|/>•·]\s*(?:home|about|contact|login|sign in|sign up|menu|privacy|terms))+\s*$",
    re.IGNORECASE,
)

_UNSAFE_BLOCK_RE = re.compile(
    r"<(script|style|iframe|noscript)\b[^>]*>.*?</\1>",
    re.IGNORECASE | re.DOTALL,
)
_HTML_TAG_RE = re.compile(r"<[^>]+>")
_HYPHEN_BREAK_RE = re.compile(r"([A-Za-z])-\s*\n\s*([A-Za-z])")
_MULTI_SPACE_RE = re.compile(r"[ \t\u00a0]+")
_ZERO_WIDTH_RE = re.compile(r"[\u200b-\u200d\ufeff]")
_STRUCTURED_LINE_RE = re.compile(r"^\s*(?:#{1,6}\s|[-*•]\s|\d+[.)]\s|\|)")


def extract_from_pdf(data: bytes) -> str:
    """Extract structured text from PDF bytes using PyMuPDF (fitz)."""
    if not data:
        raise ValueError("PDF payload is empty.")
    try:
        doc = fitz.open(stream=data, filetype="pdf")
    except Exception as exc:
        raise ValueError("Invalid or corrupted PDF file.") from exc

    try:
        pages: list[str] = []
        for page in doc:
            page_text = page.get_text("text", sort=True)
            if page_text.strip():
                pages.append(page_text.strip())
        if not pages:
            raise ValueError("PDF contains no extractable text.")
        return "\n\n".join(pages)
    finally:
        doc.close()


async def _default_fetch_html(url: str) -> str:
    async with httpx.AsyncClient(follow_redirects=True, timeout=20.0) as client:
        response = await client.get(
            url,
            headers={"User-Agent": "AutumnBot/1.0 (+local-reading-companion)"},
        )
        response.raise_for_status()
        return response.text


_HTML_BOILERPLATE_RE = re.compile(
    r"<(script|style|iframe|noscript|nav|footer)\b[^>]*>.*?</\1>",
    re.IGNORECASE | re.DOTALL,
)


async def extract_from_url(
    url: str,
    *,
    fetch_html: Callable[[str], Awaitable[str]] | None = None,
) -> str:
    """Download HTML from URL and extract main content as Markdown via trafilatura."""
    fetcher = fetch_html or _default_fetch_html
    html = await fetcher(url)
    if not html or not html.strip():
        raise ValueError("Fetched URL returned empty HTML.")

    sanitized_html = _HTML_BOILERPLATE_RE.sub("", html)
    extracted = trafilatura.extract(
        sanitized_html,
        output_format="markdown",
        include_tables=True,
        include_links=False,
        no_fallback=False,
    )
    if not extracted or not extracted.strip():
        raise ValueError("Could not extract main content from URL.")
    return extracted.strip()


def _phase1_format_clean(text: str, source_type: SourceType) -> str:
    """Drop headers/footers, page numbers, repeated nav, watermarks, and disclaimers."""
    lines = text.splitlines()
    stripped_counts = Counter(line.strip() for line in lines if 0 < len(line.strip()) <= 80)
    repeated_short_lines = {line for line, count in stripped_counts.items() if count >= 3}

    kept: list[str] = []
    for line in lines:
        stripped = line.strip()
        if not stripped:
            kept.append("")
            continue
        if stripped in repeated_short_lines:
            continue
        if _WATERMARK_RE.match(stripped):
            continue
        if _DISCLAIMER_RE.search(stripped) and len(stripped) <= 160:
            continue
        if source_type == "pdf" and _PAGE_NUMBER_RE.match(stripped):
            continue
        if source_type == "url" and _NAV_LINE_RE.match(stripped):
            continue
        kept.append(line)
    return "\n".join(kept)


def _rejoin_wrapped_lines(text: str) -> str:
    """Rejoin single-newline wrapped sentences while preserving paragraphs, headings, and lists."""
    paragraphs = re.split(r"\n{2,}", text)
    rebuilt: list[str] = []

    for para in paragraphs:
        lines = [ln.strip() for ln in para.splitlines() if ln.strip()]
        if not lines:
            continue

        merged: list[str] = []
        for ln in lines:
            if not merged:
                merged.append(ln)
                continue
            prev = merged[-1]
            if _STRUCTURED_LINE_RE.match(ln) or _STRUCTURED_LINE_RE.match(prev):
                merged.append(ln)
            elif prev.endswith((".", "!", "?", ":", ";")):
                merged.append(f"{prev} {ln}")
            else:
                merged[-1] = f"{prev} {ln}"
        rebuilt.append("\n".join(merged))

    return "\n\n".join(rebuilt)


def _phase2_general_clean(text: str) -> str:
    """Strip unsafe tags, fix hyphenation/line-breaks, and normalize spacing."""
    cleaned = _UNSAFE_BLOCK_RE.sub("", text)
    cleaned = _HTML_TAG_RE.sub("", cleaned)
    cleaned = _ZERO_WIDTH_RE.sub("", cleaned)
    cleaned = cleaned.replace("\r\n", "\n").replace("\r", "\n")
    cleaned = _HYPHEN_BREAK_RE.sub(r"\1\2", cleaned)
    cleaned = _rejoin_wrapped_lines(cleaned)
    cleaned = _MULTI_SPACE_RE.sub(" ", cleaned)
    cleaned = re.sub(r"\n{3,}", "\n\n", cleaned)
    return cleaned.strip()


def clean_text(text: str, source_type: SourceType = "raw") -> str:
    """Run two-phase cleaning (format-based then general) on extracted text."""
    phase1 = _phase1_format_clean(text, source_type)
    return _phase2_general_clean(phase1)
