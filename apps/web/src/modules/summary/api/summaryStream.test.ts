import { afterEach, describe, expect, it, vi } from "vitest"

import { submitSummaryStream } from "@/modules/summary/api/summaryStream"

function makeSseStream(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder()
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk))
      }
      controller.close()
    },
  })
}

describe("submitSummaryStream", () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("parses SSE events through summary results", async () => {
    const sse = [
      'event: cleaning data\ndata: {"token_count": 42}\n\n',
      'event: starting Summarizing text\ndata: {"doc_id": 7}\n\n',
      'event: Summarizing progression\ndata: {"completed": 1, "total": 1}\n\n',
      'event: summary results\ndata: {"doc_id": 7, "summary": "Key takeaways.", "token_count": 42}\n\n',
    ]

    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(makeSseStream(sse), {
        status: 200,
        headers: { "Content-Type": "text/event-stream" },
      })
    )

    const progress: string[] = []
    const onResourceReady = vi.fn()
    const onResult = vi.fn()
    const onError = vi.fn()

    await submitSummaryStream(
      { sourceType: "raw", text: "Some article text." },
      {
        onProgress: (msg) => progress.push(msg),
        onResourceReady,
        onResult,
        onError,
      }
    )

    expect(onResourceReady).toHaveBeenCalledWith(7, 0)
    expect(onResult).toHaveBeenCalledWith({
      docId: 7,
      summary: "Key takeaways.",
      tokenCount: 42,
    })
    expect(onError).not.toHaveBeenCalled()
    expect(progress).toContain("Cleaned text")
    expect(progress).toContain("Summarizing...")
    expect(progress).toContain("summarization done")
  })

  it("surfaces clear error on HTTP 413", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ detail: "Input exceeds maximum of 25000 tokens." }), {
        status: 413,
        headers: { "Content-Type": "application/json" },
      })
    )

    await expect(
      submitSummaryStream(
        { sourceType: "raw", text: "Too long" },
        { onProgress: vi.fn(), onResult: vi.fn(), onError: vi.fn() }
      )
    ).rejects.toThrow("Input exceeds maximum of 25000 tokens.")
  })

  it("surfaces busy error on HTTP 503", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 503 }))

    await expect(
      submitSummaryStream(
        { sourceType: "url", url: "https://example.com" },
        { onProgress: vi.fn(), onResult: vi.fn(), onError: vi.fn() }
      )
    ).rejects.toThrow(/busy or unavailable/i)
  })
})
