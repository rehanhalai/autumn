import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"

import { SplitWorkspace } from "@/modules/processing"

function renderWorkspace() {
  const client = new QueryClient({
    defaultOptions: {
      mutations: { retry: false },
    },
  })
  return render(
    <QueryClientProvider client={client}>
      <SplitWorkspace />
    </QueryClientProvider>
  )
}

describe("SplitWorkspace", () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("submits text, renders summary badges, and highlights clicked source sentence", async () => {
    const scrollIntoViewMock = vi.fn()
    Element.prototype.scrollIntoView = scrollIntoViewMock

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          sentences: [
            { id: 0, text: "First source sentence.", score: 0.9 },
            { id: 1, text: "Second source sentence.", score: 0.8 },
          ],
          summary: [{ text: "Concise summary point.", source_ids: [1] }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    )

    const user = userEvent.setup()
    renderWorkspace()

    await user.type(
      screen.getByLabelText("Source Text"),
      "First source sentence. Second source sentence."
    )
    await user.click(screen.getByRole("button", { name: "Summarize" }))

    await waitFor(() => {
      expect(screen.getByText("Concise summary point.")).toBeInTheDocument()
    })

    const badge = screen.getByRole("button", { name: "Jump to source sentence S1" })
    await user.click(badge)

    const targetSentence = screen.getByText("Second source sentence.").closest("li")
    expect(targetSentence).toHaveAttribute("data-active", "true")
    expect(scrollIntoViewMock).toHaveBeenCalled()
  })
})
