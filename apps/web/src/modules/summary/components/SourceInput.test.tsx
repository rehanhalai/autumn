import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { MAX_PDF_BYTES } from "@/modules/summary/api/summaryStream"
import { SourceInput } from "@/modules/summary/components/SourceInput"

describe("SourceInput", () => {
  it("validates empty raw text and submits trimmed text", async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()

    render(<SourceInput onSubmit={onSubmit} isProcessing={false} />)

    await user.click(screen.getByRole("button", { name: /summarize input/i }))
    expect(screen.getByText("Please paste some text to summarize.")).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()

    await user.type(screen.getByLabelText("Paste PDF, URL, or raw text"), "  Hello Autumn  ")
    await user.click(screen.getByRole("button", { name: /summarize input/i }))

    expect(onSubmit).toHaveBeenCalledWith({ sourceType: "raw", text: "Hello Autumn" })
  })

  it("auto-detects URLs and validates scheme in URL mode", async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()

    render(<SourceInput onSubmit={onSubmit} isProcessing={false} />)

    await user.click(screen.getByRole("button", { name: "URL" }))
    await user.type(screen.getByLabelText("Paste PDF, URL, or raw text"), "ftp://example.com")
    await user.click(screen.getByRole("button", { name: /summarize input/i }))
    expect(screen.getByText("Enter a valid http:// or https:// URL.")).toBeInTheDocument()

    const textarea = screen.getByLabelText("Paste PDF, URL, or raw text")
    await user.clear(textarea)
    await user.type(textarea, "https://example.com/article")
    await user.click(screen.getByRole("button", { name: /summarize input/i }))

    expect(onSubmit).toHaveBeenCalledWith({
      sourceType: "url",
      url: "https://example.com/article",
    })
  })

  it("rejects PDFs larger than 5 MB and submits valid PDF", async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()

    render(<SourceInput onSubmit={onSubmit} isProcessing={false} />)

    const oversized = new File([new Uint8Array(MAX_PDF_BYTES + 1)], "huge.pdf", {
      type: "application/pdf",
    })
    const fileInput = screen.getByLabelText("Upload PDF file")
    await user.upload(fileInput, oversized)

    expect(screen.getByText("PDF files must be 5 MB or smaller.")).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()

    const validPdf = new File(["%PDF-1.4"], "notes.pdf", { type: "application/pdf" })
    await user.upload(fileInput, validPdf)
    expect(screen.getByText("notes.pdf")).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: /summarize input/i }))
    expect(onSubmit).toHaveBeenCalledWith({ sourceType: "pdf", file: validPdf })
  })
})
