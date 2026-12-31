import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { MAX_PDF_BYTES } from "@/modules/summary/api/summaryStream"
import { SourceInput } from "@/modules/summary/components/SourceInput"

describe("SourceInput", () => {
  it("validates empty raw text and submits trimmed text on button click", async () => {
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

  it("submits on plain Enter and inserts newline on Shift+Enter", async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()

    render(<SourceInput onSubmit={onSubmit} isProcessing={false} />)

    const textarea = screen.getByLabelText("Paste PDF, URL, or raw text")
    await user.type(textarea, "First line{Shift>}{Enter}{/Shift}Second line")
    expect(onSubmit).not.toHaveBeenCalled()
    expect(textarea).toHaveValue("First line\nSecond line")

    await user.keyboard("{Enter}")
    expect(onSubmit).toHaveBeenCalledWith({
      sourceType: "raw",
      text: "First line\nSecond line",
    })
  })

  it("auto-detects http(s) URLs and bare domains without manual mode buttons", async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()

    render(<SourceInput onSubmit={onSubmit} isProcessing={false} />)

    expect(screen.queryByRole("button", { name: "URL" })).not.toBeInTheDocument()
    expect(screen.queryByText("URL")).not.toBeInTheDocument()

    const textarea = screen.getByLabelText("Paste PDF, URL, or raw text")
    await user.type(textarea, "example.com/article")
    expect(screen.getByText("URL")).toBeInTheDocument()

    await user.keyboard("{Enter}")
    expect(onSubmit).toHaveBeenCalledWith({
      sourceType: "url",
      url: "https://example.com/article",
    })

    onSubmit.mockClear()
    await user.clear(textarea)
    await user.type(textarea, "https://en.wikipedia.org/wiki/Autumn")
    await user.keyboard("{Enter}")
    expect(onSubmit).toHaveBeenCalledWith({
      sourceType: "url",
      url: "https://en.wikipedia.org/wiki/Autumn",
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
    expect(screen.getByText("PDF")).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: /summarize input/i }))
    expect(onSubmit).toHaveBeenCalledWith({ sourceType: "pdf", file: validPdf })
  })

  it("transforms into a PDF drop zone on window dragenter and attaches dropped PDF without auto-submitting", () => {
    const onSubmit = vi.fn()
    render(<SourceInput onSubmit={onSubmit} isProcessing={false} />)

    const validPdf = new File(["%PDF-1.4"], "dropped.pdf", { type: "application/pdf" })

    fireEvent.dragEnter(window, {
      dataTransfer: { types: ["Files"], files: [validPdf] },
    })

    expect(screen.getByText("Drop PDF to summarize")).toBeInTheDocument()

    fireEvent.drop(window, {
      dataTransfer: { types: ["Files"], files: [validPdf] },
    })

    expect(screen.queryByText("Drop PDF to summarize")).not.toBeInTheDocument()
    expect(screen.getByText("dropped.pdf")).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })
})
