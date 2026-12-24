"""Document ingestion (PDF, URL, RAW) and Phase 1 / Phase 2 text cleaning."""

import asyncio
import json
import re
from collections import Counter
from collections.abc import Awaitable, Callable
from typing import Literal
from urllib.parse import quote, unquote, urlparse

import fitz
import httpx
import trafilatura

SourceType = Literal["pdf", "url", "raw"]

MAX_PDF_BYTES = 5 * 1024 * 1024
_MAX_URL_RETRIES = 3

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
_COOKIE_AD_LINE_RE = re.compile(
    r"^\s*(?:accept all cookies|manage cookies|cookie settings|we use cookies|"
    r"advertisement|sponsored content|subscribe to continue)\b",
    re.IGNORECASE,
)

_UNSAFE_BLOCK_RE = re.compile(
    r"<(script|style|iframe|noscript)\b[^>]*>.*?</\1>",
    re.IGNORECASE | re.DOTALL,
)
_HTML_BOILERPLATE_RE = re.compile(
    r"<(script|style|iframe|noscript|nav|footer|aside)\b[^>]*>.*?</\1>",
    re.IGNORECASE | re.DOTALL,
)
_HTML_TAG_RE = re.compile(r"<[^>]+>")
_HYPHEN_BREAK_RE = re.compile(r"([A-Za-z])-\s*\n\s*([A-Za-z])")
_MULTI_SPACE_RE = re.compile(r"[ \t\u00a0]+")
_CONTROL_AND_ZERO_WIDTH_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u200b-\u200d\ufeff]")
_STRUCTURED_LINE_RE = re.compile(r"^\s*(?:#{1,6}\s|[-*•]\s|\d+[.)]\s|\|)")

_CITATION_BRACKET_RE = re.compile(
    r"\[(?:\d+(?:\s*[-,]\s*\d+)*|edit|citation needed)\]",
    re.IGNORECASE,
)
_PAGE_CITE_RE = re.compile(r"\(\s*pp?\.\s*\d+(?:\s*[-\u2013\u2014]\s*\d+)?\s*\)", re.IGNORECASE)
_MARKDOWN_LINK_RE = re.compile(r"\[([^\]]+)\]\((?:https?://|/)[^)]+\)")

_TRAILING_SECTION_RE = re.compile(
    r"^\s*(?:#{1,6}\s*)?(?:references|see also|further reading|external links|footnotes)\s*:?\s*$",
    re.IGNORECASE,
)
_WIKI_HEADING_RE = re.compile(r"^(={2,6})\s*(.+?)\s*\1\s*$", re.MULTILINE)


def validate_url(url: str) -> str:
    """Validate that url is a well-formed http or https URL."""
    cleaned = url.strip()
    parsed = urlparse(cleaned)
    if parsed.scheme.lower() not in {"http", "https"} or not parsed.netloc:
        raise ValueError("Invalid URL: only http and https URLs are allowed.")
    return cleaned


def _wikipedia_api_url(url: str) -> str | None:
    """Return MediaWiki API URL if url points to a Wikipedia article, else None."""
    parsed = urlparse(url)
    host = parsed.netloc.lower()
    if not host.endswith("wikipedia.org") or not parsed.path.startswith("/wiki/"):
        return None
    title = unquote(parsed.path[len("/wiki/") :]).strip("/")
    if not title or ":" in title:
        return None
    return (
        f"https://{host}/w/api.php"
        f"?action=query&prop=extracts&explaintext=1&redirects=1&format=json&titles={quote(title)}"
    )


def _wiki_extract_to_markdown(payload_text: str) -> str | None:
    """Parse MediaWiki JSON response and convert == Headings == to Markdown headings."""
    try:
        data = json.loads(payload_text)
        pages = data.get("query", {}).get("pages", {})
        if not isinstance(pages, dict):
            return None
        for page in pages.values():
            if isinstance(page, dict) and isinstance(page.get("extract"), str):
                extract = page["extract"].strip()
                if extract:
                    return _WIKI_HEADING_RE.sub(
                        lambda m: f"{'#' * (len(m.group(1)) - 1)} {m.group(2)}",
                        extract,
                    )
    except Exception:
        return None
    return None


def extract_from_pdf(data: bytes, *, max_bytes: int = MAX_PDF_BYTES) -> str:
    """Extract structured text from PDF bytes using PyMuPDF (fitz)."""
    if not data:
        raise ValueError("PDF payload is empty.")
    if len(data) > max_bytes:
        raise ValueError(f"PDF file exceeds maximum size of {max_bytes // (1024 * 1024)} MB.")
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


async def _fetch_with_retries(
    url: str,
    fetcher: Callable[[str], Awaitable[str]],
    *,
    retries: int = _MAX_URL_RETRIES,
) -> str:
    last_exc: Exception | None = None
    for attempt in range(retries):
        try:
            return await fetcher(url)
        except Exception as exc:
            last_exc = exc
            if attempt < retries - 1:
                await asyncio.sleep(0.05 * (attempt + 1))
    assert last_exc is not None
    raise last_exc


async def extract_from_url(
    url: str,
    *,
    fetch_html: Callable[[str], Awaitable[str]] | None = None,
) -> str:
    """Download HTML (or Wikipedia MediaWiki extract) and extract main content as Markdown."""
    valid_url = validate_url(url)
    fetcher = fetch_html or _default_fetch_html

    wiki_api = _wikipedia_api_url(valid_url)
    if wiki_api is not None and fetch_html is None:
        try:
            api_body = await _fetch_with_retries(wiki_api, fetcher)
            wiki_md = _wiki_extract_to_markdown(api_body)
            if wiki_md:
                return wiki_md
        except Exception:
            pass

    html = await _fetch_with_retries(valid_url, fetcher)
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


def _phase1_format_clean(text: str, source_type: SourceType) -> str:
    """Apply Phase 1 format-specific cleaning for RAW, URL, or PDF."""
    normalized = text.encode("utf-8", errors="replace").decode("utf-8")
    normalized = normalized.replace("\r\n", "\n").replace("\r", "\n")

    if source_type == "raw":
        cleaned = _UNSAFE_BLOCK_RE.sub("", normalized)
        cleaned = _HTML_TAG_RE.sub("", cleaned)
        return _CONTROL_AND_ZERO_WIDTH_RE.sub("", cleaned)

    lines = normalized.splitlines()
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
        if source_type == "url" and (
            _NAV_LINE_RE.match(stripped) or _COOKIE_AD_LINE_RE.match(stripped)
        ):
            continue
        kept.append(line)

    joined = "\n".join(kept)
    if source_type == "pdf":
        joined = _HYPHEN_BREAK_RE.sub(r"\1\2", joined)
        joined = _rejoin_wrapped_lines(joined)
    return joined


def _strip_trailing_boilerplate_sections(text: str) -> str:
    """Drop trailing boilerplate sections like References, See also, Further reading."""
    lines = text.splitlines()
    non_empty_total = sum(1 for ln in lines if ln.strip())
    if non_empty_total == 0:
        return text

    seen_non_empty = 0
    for idx, line in enumerate(lines):
        if line.strip():
            seen_non_empty += 1
        if seen_non_empty > 1 and _TRAILING_SECTION_RE.match(line):
            return "\n".join(lines[:idx]).rstrip()
    return text


def _phase2_general_clean(text: str) -> str:
    """Strip unsafe tags, citations, trailing boilerplate, and normalize spacing."""
    cleaned = _UNSAFE_BLOCK_RE.sub("", text)
    cleaned = _HTML_TAG_RE.sub("", cleaned)
    cleaned = _CONTROL_AND_ZERO_WIDTH_RE.sub("", cleaned)
    cleaned = _MARKDOWN_LINK_RE.sub(r"\1", cleaned)
    cleaned = _CITATION_BRACKET_RE.sub("", cleaned)
    cleaned = _PAGE_CITE_RE.sub("", cleaned)
    cleaned = _strip_trailing_boilerplate_sections(cleaned)

    lines = [_MULTI_SPACE_RE.sub(" ", ln).strip() for ln in cleaned.splitlines()]
    cleaned = "\n".join(lines)
    cleaned = re.sub(r"\n{3,}", "\n\n", cleaned)
    return cleaned.strip()


def clean_text(text: str, source_type: SourceType = "raw") -> str:
    """Run two-phase cleaning (format-based then general) on extracted text."""
    phase1 = _phase1_format_clean(text, source_type)
    return _phase2_general_clean(phase1)
