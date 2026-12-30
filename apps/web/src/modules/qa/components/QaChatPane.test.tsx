import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { QaChatPane } from "@/modules/qa/components/QaChatPane"
import type { QaMessage } from "@/modules/qa/types"

describe("QaChatPane", () => {
  it("renders single-turn hint, expandable citations, abstention, and retry action", async () => {
    const user = userEvent.setup()
    const onBack = vi.fn()
    const onRetry = vi.fn()

    const messages: QaMessage[] = [
      {
        id: "m1",
        question: "What powers cells?",
        answer: "ATP powers cells [1].",
        status: "completed",
        citations: [
          {
            chunk_id: 11,
            chunk_index: 2,
            snippet: "ATP is the energy currency that powers cells.",
            score: 0.88,
          },
        ],
        created_at: "2026-12-28T10:00:00Z",
      },
      {
        id: "m2",
        question: "Best pizza recipe?",
        answer: "Not found in this document.",
        status: "abstained",
        citations: [
          { chunk_id: 12, chunk_index: 0, snippet: "Closest unrelated chunk.", score: 0.3 },
        ],
        created_at: "2026-12-28T10:01:00Z",
      },
      {
        id: "m3",
        question: "Failing question?",
        answer: "Embedding model missing offline.",
        status: "failed",
        citations: [],
        created_at: "2026-12-28T10:02:00Z",
      },
    ]

    render(
      <QaChatPane
        messages={messages}
        submitError={null}
        focusedMessageId="m1"
        isSubmitting={false}
        onBackToSummary={onBack}
        onRetry={onRetry}
      />
    )

    expect(
      screen.getByText("Each question is answered on its own from this document.")
    ).toBeInTheDocument()

    // Click citation chip [1] to reveal verbatim snippet.
    await user.click(screen.getByRole("button", { name: "[1]" }))
    expect(screen.getByText("ATP is the energy currency that powers cells.")).toBeInTheDocument()

    // Abstained message shows muted notice and closest passages collapsed by default.
    expect(screen.getByText("Not found in this document.")).toBeInTheDocument()
    expect(screen.queryByText(/Closest unrelated chunk/)).not.toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: /Closest searched passages/i }))
    expect(screen.getByText(/Closest unrelated chunk/)).toBeInTheDocument()

    // Retry button triggers callback with failed question.
    await user.click(screen.getByRole("button", { name: /Retry/i }))
    expect(onRetry).toHaveBeenCalledWith("Failing question?")

    // Back to Summary button works.
    await user.click(screen.getByRole("button", { name: /Back to Summary/i }))
    expect(onBack).toHaveBeenCalledTimes(1)
  })
})
