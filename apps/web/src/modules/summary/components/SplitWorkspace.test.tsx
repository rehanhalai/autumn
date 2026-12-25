import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { SplitWorkspace } from "@/modules/summary/components/SplitWorkspace"
import { TooltipProvider } from "@/shared/ui/tooltip"

describe("SplitWorkspace", () => {
  it("renders skeleton and live SSE progress card while processing", () => {
    render(
      <TooltipProvider>
        <SplitWorkspace
          status="processing"
          sourceType="raw"
          resourceText="Metacognition is thinking about thinking."
          summaryText=""
          progressEvents={[
            { id: "1", timestamp: "07:09:12", message: "Cleaned text", percent: 60 },
            { id: "2", timestamp: "07:09:14", message: "Summarizing...", percent: 75 },
          ]}
          errorMessage={null}
          activeDocId={1}
          onReset={vi.fn()}
        />
      </TooltipProvider>
    )

    expect(screen.getByText("Metacognition is thinking about thinking.")).toBeInTheDocument()
    expect(screen.getByLabelText("Loading summary")).toBeInTheDocument()
    expect(screen.getByText("Live SSE Progress")).toBeInTheDocument()
    expect(screen.getByText("75%")).toBeInTheDocument()
    expect(screen.getByText("07:09:12 · Cleaned text")).toBeInTheDocument()
    expect(screen.getByText("07:09:14 · Summarizing...")).toBeInTheDocument()
  })

  it("renders formatted summary, metrics, and flash notes CTA when done", () => {
    render(
      <TooltipProvider>
        <SplitWorkspace
          status="done"
          sourceType="url"
          resourceText="Source content here"
          summaryText={"# Overview\nConcise summary [1].\n- Key point one"}
          progressEvents={[]}
          durationSeconds={1.8}
          tokenCount={120}
          errorMessage={null}
          activeDocId={1}
          onReset={vi.fn()}
        />
      </TooltipProvider>
    )

    expect(screen.getByRole("heading", { name: "Overview" })).toBeInTheDocument()
    expect(screen.getByText("Key point one")).toBeInTheDocument()
    expect(screen.getByText("Summarization done")).toBeInTheDocument()
    expect(screen.getByText("1.8s · 120 tokens")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /view concept map/i })).toBeDisabled()
    expect(screen.getByRole("button", { name: /auto generate flash notes/i })).toBeDisabled()
  })

  it("fires view concept map and flash notes callbacks with activeDocId", async () => {
    const user = userEvent.setup()
    const onViewConceptMap = vi.fn()
    const onGenerateFlashNotes = vi.fn()

    render(
      <TooltipProvider>
        <SplitWorkspace
          status="done"
          sourceType="raw"
          resourceText="Source content"
          summaryText="Summary text"
          progressEvents={[]}
          errorMessage={null}
          activeDocId={42}
          onReset={vi.fn()}
          onViewConceptMap={onViewConceptMap}
          onGenerateFlashNotes={onGenerateFlashNotes}
        />
      </TooltipProvider>
    )

    await user.click(screen.getByRole("button", { name: /view concept map/i }))
    expect(onViewConceptMap).toHaveBeenCalledWith(42)

    await user.click(screen.getByRole("button", { name: /auto generate flash notes/i }))
    expect(onGenerateFlashNotes).toHaveBeenCalledWith(42)
  })

  it("renders error alert with retry action", async () => {
    const user = userEvent.setup()
    const onReset = vi.fn()

    render(
      <TooltipProvider>
        <SplitWorkspace
          status="error"
          sourceType="raw"
          resourceText="Source content"
          summaryText=""
          progressEvents={[]}
          errorMessage="Input exceeds maximum of 25000 tokens."
          activeDocId={null}
          onReset={onReset}
        />
      </TooltipProvider>
    )

    expect(screen.getByText("Input exceeds maximum of 25000 tokens.")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: /try again/i }))
    expect(onReset).toHaveBeenCalledTimes(1)
  })
})
