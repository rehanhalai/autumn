"""Tests for PDF/URL/RAW ingestion and two-phase text cleaning."""

import fitz
import pytest

from autumn_api.modules.processing.ingestion import (
    clean_text,
    extract_from_pdf,
    extract_from_url,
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


def test_extract_from_pdf_raises_on_empty_or_invalid_bytes() -> None:
    with pytest.raises(ValueError, match="PDF"):
        extract_from_pdf(b"not a valid pdf")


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


def test_clean_text_phase2_fixes_hyphenation_wrapped_lines_and_strips_scripts() -> None:
    messy = (
        "<script>alert('xss')</script>"
        "<style>body { color: red; }</style>"
        "This is infor-\nmation that wraps\nacross lines.\n\n"
        "# Heading One\n"
        "- First bullet\n"
        "- Second   bullet\u00a0here"
    )
    cleaned = clean_text(messy, source_type="raw")
    assert "alert" not in cleaned
    assert "color: red" not in cleaned
    assert "information that wraps across lines." in cleaned
    assert "# Heading One" in cleaned
    assert "- First bullet" in cleaned
    assert "- Second bullet here" in cleaned
