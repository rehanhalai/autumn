import { act, renderHook } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { getDocument } from "@/modules/summary/api/summaryStream"
import { useSummaryPipeline } from "@/modules/summary/hooks/useSummaryPipeline"
import type { DocumentDetail } from "@/modules/summary/types"

vi.mock("@/modules/summary/api/summaryStream", () => ({
  getDocument: vi.fn(),
  submitSummaryStream: vi.fn(),
}))

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((res) => {
    resolve = res
  })
  return { promise, resolve }
}

function makeDoc(id: number, cleanedText: string, summary: string | null): DocumentDetail {
  return {
    id,
    source_type: "url",
    source_ref: `https://example.com/${id}`,
    cleaned_text: cleanedText,
    token_count: 100,
    summary,
    created_at: "2026-12-27T00:00:00Z",
    updated_at: "2026-12-27T00:00:00Z",
  }
}

describe("useSummaryPipeline", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("ignores a late response from a previously selected document", async () => {
    const docA = deferred<DocumentDetail>()
    const docB = deferred<DocumentDetail>()

    vi.mocked(getDocument).mockImplementation((id) => {
      return id === 1 ? docA.promise : docB.promise
    })

    const { result } = renderHook(() => useSummaryPipeline())

    act(() => {
      void result.current.selectDocument(1)
    })
    act(() => {
      void result.current.selectDocument(2)
    })

    await act(async () => {
      docB.resolve(makeDoc(2, "Resource B", null))
      await docB.promise
    })

    expect(result.current.activeDocId).toBe(2)
    expect(result.current.resourceText).toBe("Resource B")

    await act(async () => {
      docA.resolve(makeDoc(1, "Resource A", null))
      await docA.promise
    })

    expect(result.current.activeDocId).toBe(2)
    expect(result.current.resourceText).toBe("Resource B")
  })
})
