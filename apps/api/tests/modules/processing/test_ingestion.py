"""Tests for PDF/URL/RAW ingestion and Phase 1 / Phase 2 text cleaning."""

import fitz
import pytest

from autumn_api.modules.processing.ingestion import (
    clean_text,
    extract_from_pdf,
    extract_from_url,
    validate_url,
)


def _make_pdf_bytes(pages: list[str]) -> bytes:
    """Create an in-memory PDF document using PyMuPDF."""
    doc = fitz.open()
    for page_text in pages:
        page = doc.new_page()
        page.insert_text((72, 72), page_text)
    data = doc.tobytes()
    doc.close()
    return data


def test_extract_from_pdf_preserves_structure_and_numbers() -> None:
    pdf_bytes = _make_pdf_bytes(
        [
            "Quarterly Report 2026\n\n- Revenue grew 18.5%\n- Active users: 42,000\n",
            "Page 2\n\nItem   Q1   Q2\nAlpha  10   20\n",
        ]
    )
    extracted = extract_from_pdf(pdf_bytes)
    assert "Quarterly Report 2026" in extracted
    assert "18.5%" in extracted
    assert "42,000" in extracted
    assert "Alpha" in extracted


def test_extract_from_pdf_raises_on_empty_invalid_or_oversized_bytes() -> None:
    with pytest.raises(ValueError, match="PDF"):
        extract_from_pdf(b"not a valid pdf")
    with pytest.raises(ValueError, match="maximum size"):
        extract_from_pdf(b"x" * (5 * 1024 * 1024 + 1))


def test_validate_url_rejects_non_http_schemes() -> None:
    assert validate_url("https://example.com/a") == "https://example.com/a"
    with pytest.raises(ValueError, match="Invalid URL"):
        validate_url("file:///etc/passwd")
    with pytest.raises(ValueError, match="Invalid URL"):
        validate_url("not-a-url")


async def test_extract_from_url_retries_three_times_on_failure() -> None:
    attempts = 0

    async def flaky_fetch(_url: str) -> str:
        nonlocal attempts
        attempts += 1
        if attempts < 3:
            raise RuntimeError("Transient network error")
        return (
            "<html><body><article><h1>Title</h1><p>Recovered body text.</p></article></body></html>"
        )

    markdown = await extract_from_url("https://example.com/post", fetch_html=flaky_fetch)
    assert attempts == 3
    assert "Recovered body text." in markdown


async def test_extract_from_url_converts_html_to_markdown() -> None:
    sample_html = """
    <html>
      <head><title>Spaced Repetition</title></head>
      <body>
        <nav>Home | About | Login</nav>
        <script>console.log("tracking");</script>
        <main>
          <h1>Spaced Repetition Guide</h1>
          <p>Active recall strengthens long-term memory.</p>
          <p>Reviewing at increasing intervals prevents forgetting.</p>
        </main>
        <footer>Copyright 2026 Example Inc. All rights reserved.</footer>
      </body>
    </html>
    """

    async def fake_fetch(_url: str) -> str:
        return sample_html

    markdown = await extract_from_url("https://example.com/guide", fetch_html=fake_fetch)
    assert "Spaced Repetition Guide" in markdown
    assert "Active recall strengthens long-term memory." in markdown
    assert "console.log" not in markdown
    assert "Home | About | Login" not in markdown


def test_clean_text_phase1_drops_headers_footers_page_numbers_and_watermarks() -> None:
    raw_pdf_text = "\n".join(
        [
            "ACME CORP INTERNAL",
            "Page 1",
            "CONFIDENTIAL",
            "First paragraph starts here.",
            "ACME CORP INTERNAL",
            "- 2 -",
            "Second paragraph continues here.",
            "ACME CORP INTERNAL",
            "Page 3 of 10",
            "All rights reserved. Terms of Service | Privacy Policy",
        ]
    )
    cleaned = clean_text(raw_pdf_text, source_type="pdf")
    assert "First paragraph starts here." in cleaned
    assert "Second paragraph continues here." in cleaned
    assert "ACME CORP INTERNAL" not in cleaned
    assert "CONFIDENTIAL" not in cleaned
    assert "Page 1" not in cleaned
    assert "- 2 -" not in cleaned
    assert "Page 3 of 10" not in cleaned
    assert "All rights reserved" not in cleaned


def test_clean_text_phase2_strips_citations_links_boilerplate_and_scripts() -> None:
    messy = (
        "<script>alert('xss')</script>"
        "<style>body { color: red; }</style>"
        "Memory improves with [active recall](https://example.com/recall) [1] (p. 12).\n\n"
        "# Heading One\n"
        "- First bullet: 18.5% growth ($100 = 100%)\n"
        "- Second   bullet\u00a0here\u200b\n\n"
        "## References\n"
        "1. Some reference entry."
    )
    cleaned = clean_text(messy, source_type="raw")
    assert "alert" not in cleaned
    assert "color: red" not in cleaned
    assert "[1]" not in cleaned
    assert "(p. 12)" not in cleaned
    assert "active recall" in cleaned
    assert "https://example.com/recall" not in cleaned
    assert "18.5% growth ($100 = 100%)" in cleaned
    assert "# Heading One" in cleaned
    assert "- Second bullet here" in cleaned
    assert "References" not in cleaned
    assert "Some reference entry" not in cleaned
