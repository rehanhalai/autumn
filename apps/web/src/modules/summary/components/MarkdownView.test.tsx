import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { MarkdownView } from "@/modules/summary/components/MarkdownView"

describe("MarkdownView", () => {
  it("normalizes inline dividers, headings, and bullets from compact LLM output", () => {
    const content = "Overview sentence. --- ## Key Points: - First item\n- Second item"

    render(<MarkdownView content={content} />)

    expect(screen.getByText("Overview sentence.")).toBeInTheDocument()
    expect(screen.getByRole("separator")).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Key Points:" })).toBeInTheDocument()
    expect(screen.getByText("First item")).toBeInTheDocument()
    expect(screen.getByText("Second item")).toBeInTheDocument()
  })

  it("renders headings, lists, and GFM tables cleanly", () => {
    const content = [
      "# Main Topic",
      "",
      "1. First step",
      "2. Second step",
      "",
      "| Part of a series on |",
      "| --- |",
      "| Cognitive psychology |",
    ].join("\n")

    render(<MarkdownView content={content} />)

    expect(screen.getByRole("heading", { name: "Main Topic" })).toBeInTheDocument()
    expect(screen.getByText("First step")).toBeInTheDocument()
    expect(screen.getByText("Second step")).toBeInTheDocument()
    expect(screen.getByRole("columnheader", { name: "Part of a series on" })).toBeInTheDocument()
    expect(screen.getByRole("cell", { name: "Cognitive psychology" })).toBeInTheDocument()
  })
})
