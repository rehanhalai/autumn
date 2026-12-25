import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ConceptMapWorkspace } from "@/modules/concept-map/components/ConceptMapWorkspace"
import type { ConceptMapData } from "@/modules/concept-map/types"

const mockFetchConceptMap = vi.fn<(docId: number) => Promise<ConceptMapData>>()

vi.mock("@/modules/concept-map/api/conceptMapApi", () => ({
  fetchConceptMap: (docId: number) => mockFetchConceptMap(docId),
}))

const sampleData: ConceptMapData = {
  doc_id: 1,
  nodes: [
    {
      id: 1,
      label: "neuroplasticity",
      score: 0.94,
      is_center: true,
      sentence_ids: [10],
      sentences: [
        {
          id: 10,
          sentence_index: 0,
          text: "Neuroplasticity allows the brain to reorganize itself.",
        },
      ],
    },
    {
      id: 2,
      label: "active recall",
      score: 0.82,
      is_center: false,
      sentence_ids: [10, 11],
      sentences: [
        {
          id: 10,
          sentence_index: 0,
          text: "Neuroplasticity allows the brain to reorganize itself.",
        },
        {
          id: 11,
          sentence_index: 1,
          text: "Active recall strengthens long-term memory.",
        },
      ],
    },
    {
      id: 3,
      label: "memory",
      score: 0.71,
      is_center: false,
      sentence_ids: [11],
      sentences: [
        {
          id: 11,
          sentence_index: 1,
          text: "Active recall strengthens long-term memory.",
        },
      ],
    },
  ],
  edges: [
    { source_id: 1, target_id: 2, weight: 1 },
    { source_id: 2, target_id: 3, weight: 1 },
  ],
}

describe("ConceptMapWorkspace", () => {
  beforeEach(() => {
    mockFetchConceptMap.mockReset()
  })

  it("renders radial map with center node selected, jumps via neighbor chip, and clears", async () => {
    const user = userEvent.setup()
    mockFetchConceptMap.mockResolvedValueOnce(sampleData)

    render(<ConceptMapWorkspace docId={1} onBackToSummary={vi.fn()} />)

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "neuroplasticity" })).toBeInTheDocument()
    })
    expect(screen.getByText("Main topic")).toBeInTheDocument()
    expect(
      screen.getByText("Neuroplasticity allows the brain to reorganize itself.")
    ).toBeInTheDocument()

    const wikiLink = screen.getByRole("link", { name: /read more on wikipedia/i })
    expect(wikiLink).toHaveAttribute(
      "href",
      "https://en.wikipedia.org/wiki/Special:Search?search=neuroplasticity"
    )

    // Jump to neighbor via chip (should not re-fetch)
    const chips = screen.getAllByRole("button", { name: "active recall" })
    await user.click(chips[chips.length - 1])

    expect(screen.getByRole("heading", { name: "active recall" })).toBeInTheDocument()
    expect(screen.getByText("Active recall strengthens long-term memory.")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /read more on wikipedia/i })).toHaveAttribute(
      "href",
      "https://en.wikipedia.org/wiki/Special:Search?search=active%20recall"
    )
    expect(mockFetchConceptMap).toHaveBeenCalledTimes(1)

    // Clear selection shows hint
    await user.click(screen.getByRole("button", { name: "Clear" }))
    expect(screen.getByText(/click any concept bubble on the map/i)).toBeInTheDocument()
  })

  it("renders empty state when backend returns fewer than 3 concepts", async () => {
    mockFetchConceptMap.mockResolvedValueOnce({ doc_id: 1, nodes: [], edges: [] })

    render(<ConceptMapWorkspace docId={1} onBackToSummary={vi.fn()} />)

    await waitFor(() => {
      expect(screen.getByText("Too few concepts to map")).toBeInTheDocument()
    })
  })

  it("renders error alert with retry action", async () => {
    const user = userEvent.setup()
    mockFetchConceptMap
      .mockRejectedValueOnce(new Error("Network error"))
      .mockResolvedValueOnce(sampleData)

    render(<ConceptMapWorkspace docId={1} onBackToSummary={vi.fn()} />)

    await waitFor(() => {
      expect(screen.getByText("Network error")).toBeInTheDocument()
    })

    await user.click(screen.getByRole("button", { name: "Retry" }))
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "neuroplasticity" })).toBeInTheDocument()
    })
  })
})
