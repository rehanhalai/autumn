import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter } from "react-router-dom"
import { describe, expect, it, vi } from "vitest"

import type { DocumentSummary } from "@/modules/summary/types"
import { AppShell } from "@/shared/components/app-shell"
import { ThemeProvider } from "@/shared/components/theme-provider"
import { TooltipProvider } from "@/shared/ui/tooltip"

const SAMPLE_ITEMS: DocumentSummary[] = [
  {
    id: 1,
    source_type: "url",
    source_ref: "https://en.wikipedia.org/wiki/Metacognition",
    title: "Metacognition",
    job_status: "completed",
    token_count: 1200,
    created_at: "2026-12-27T00:00:00Z",
    updated_at: "2026-12-27T00:00:00Z",
  },
  {
    id: 2,
    source_type: "url",
    source_ref: "https://en.wikipedia.org/wiki/Psychology",
    title: null,
    job_status: "queued",
    token_count: 0,
    created_at: "2026-12-27T00:01:00Z",
    updated_at: "2026-12-27T00:01:00Z",
  },
  {
    id: 3,
    source_type: "url",
    source_ref: "https://en.wikipedia.org/wiki/Cognitive_bias",
    title: null,
    job_status: "running",
    token_count: 0,
    created_at: "2026-12-27T00:02:00Z",
    updated_at: "2026-12-27T00:02:00Z",
  },
]

describe("AppShell sidebar history", () => {
  it("shows loading skeletons for queued and running items and topic title for completed items", () => {
    render(
      <MemoryRouter>
        <ThemeProvider>
          <TooltipProvider>
            <AppShell
              items={SAMPLE_ITEMS}
              activeDocId={1}
              isLoading={false}
              onStartNew={vi.fn()}
              onSelectDocument={vi.fn()}
              onDeleteDocument={vi.fn()}
            >
              <div>Workspace</div>
            </AppShell>
          </TooltipProvider>
        </ThemeProvider>
      </MemoryRouter>
    )

    expect(screen.getByText("Metacognition")).toBeInTheDocument()
    expect(
      screen.queryByText("https://en.wikipedia.org/wiki/Metacognition")
    ).not.toBeInTheDocument()
    expect(screen.getAllByLabelText("Loading summary title")).toHaveLength(2)
  })

  it("allows selecting both completed and queued documents from history", async () => {
    const user = userEvent.setup()
    const onSelectDocument = vi.fn()

    render(
      <MemoryRouter>
        <ThemeProvider>
          <TooltipProvider>
            <AppShell
              items={SAMPLE_ITEMS}
              activeDocId={null}
              isLoading={false}
              onStartNew={vi.fn()}
              onSelectDocument={onSelectDocument}
              onDeleteDocument={vi.fn()}
            >
              <div>Workspace</div>
            </AppShell>
          </TooltipProvider>
        </ThemeProvider>
      </MemoryRouter>
    )

    await user.click(screen.getByText("Metacognition"))
    expect(onSelectDocument).toHaveBeenCalledWith(1)

    const skeletons = screen.getAllByLabelText("Loading summary title")
    await user.click(skeletons[0])
    expect(onSelectDocument).toHaveBeenCalledWith(2)
  })
})
