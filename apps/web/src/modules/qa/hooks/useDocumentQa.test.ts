import { act, renderHook, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { useDocumentQa } from "@/modules/qa/hooks/useDocumentQa"

class MockEventSource {
  static instances: MockEventSource[] = []
  listeners = new Map<string, Set<(event: MessageEvent<string>) => void>>()
  url: string
  closed = false

  constructor(url: string) {
    this.url = url
    MockEventSource.instances.push(this)
  }

  addEventListener(type: string, listener: (event: MessageEvent<string>) => void) {
    const set = this.listeners.get(type) ?? new Set()
    set.add(listener)
    this.listeners.set(type, set)
  }

  removeEventListener(type: string, listener: (event: MessageEvent<string>) => void) {
    this.listeners.get(type)?.delete(listener)
  }

  close() {
    this.closed = true
  }

  emit(type: string, data: Record<string, unknown>) {
    const event = new MessageEvent(type, { data: JSON.stringify(data) })
    this.listeners.get(type)?.forEach((fn) => fn(event))
  }
}

describe("useDocumentQa", () => {
  beforeEach(() => {
    MockEventSource.instances = []
    vi.stubGlobal("EventSource", MockEventSource)
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input)
        if (!init?.method || init.method === "GET") {
          return new Response(JSON.stringify([]), { status: 200 })
        }
        if (url.endsWith("/qa")) {
          return new Response(
            JSON.stringify({
              message_id: "msg-1",
              status: "running",
              queue_position: 0,
              deduped: false,
            }),
            { status: 202 }
          )
        }
        return new Response("{}", { status: 404 })
      })
    )
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("buffers early qa.* events for active doc before 202 response resolves and ignores other docs", async () => {
    let resolvePost!: (res: Response) => void
    const postPromise = new Promise<Response>((resolve) => {
      resolvePost = resolve
    })

    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        if (!init?.method || init.method === "GET") {
          return Promise.resolve(new Response(JSON.stringify([]), { status: 200 }))
        }
        if (String(input).endsWith("/qa")) {
          return postPromise
        }
        return Promise.resolve(new Response("{}", { status: 404 }))
      })
    )

    const { result } = renderHook(() => useDocumentQa(10))
    await waitFor(() => expect(MockEventSource.instances).toHaveLength(1))
    const es = MockEventSource.instances[0]

    let submitPromise!: Promise<boolean>
    act(() => {
      submitPromise = result.current.submitQuestion("What is ATP?")
    })

    // Emit early events BEFORE POST /qa resolves.
    act(() => {
      es.emit("qa.token", { doc_id: 99, message_id: "msg-1", text: "WRONG DOC" })
      es.emit("qa.indexing", {
        doc_id: 10,
        message_id: "msg-1",
        message: "Indexing document for search...",
      })
      es.emit("qa.token", { doc_id: 10, message_id: "msg-1", text: "ATP powers " })
      es.emit("qa.token", { doc_id: 10, message_id: "msg-1", text: "cells [1]." })
    })

    act(() => {
      resolvePost(
        new Response(
          JSON.stringify({
            message_id: "msg-1",
            status: "running",
            queue_position: 0,
            deduped: false,
          }),
          { status: 202 }
        )
      )
    })

    await act(async () => {
      await submitPromise
    })

    expect(result.current.isChatView).toBe(true)
    expect(result.current.messages).toHaveLength(1)
    expect(result.current.messages[0].answer).toBe("ATP powers cells [1].")
    expect(result.current.messages[0].answer).not.toContain("WRONG DOC")

    act(() => {
      es.emit("qa.done", {
        doc_id: 10,
        message_id: "msg-1",
        status: "completed",
        answer: "ATP powers cells [1].",
        citations: [{ chunk_id: 1, chunk_index: 0, snippet: "ATP powers cells.", score: 0.9 }],
      })
    })

    expect(result.current.messages[0].status).toBe("completed")
    expect(result.current.messages[0].citations).toHaveLength(1)
  })

  it("shows friendly inline errors for HTTP 409 and 429", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(new Response(JSON.stringify([]), { status: 200 }))
        .mockResolvedValueOnce(new Response("{}", { status: 409 }))
        .mockResolvedValueOnce(new Response("{}", { status: 429 }))
    )

    const { result } = renderHook(() => useDocumentQa(1))
    await waitFor(() => expect(MockEventSource.instances).toHaveLength(1))

    await act(async () => {
      await result.current.submitQuestion("Q1?")
    })
    expect(result.current.submitError).toBe(
      "This document is still processing. Try again in a moment."
    )

    await act(async () => {
      await result.current.submitQuestion("Q2?")
    })
    expect(result.current.submitError).toBe("Queue is full. Wait for a running question to finish.")
  })

  it("deduplicates bubble when server returns deduped: true", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(new Response(JSON.stringify([]), { status: 200 }))
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              message_id: "msg-same",
              status: "queued",
              queue_position: 1,
              deduped: false,
            }),
            { status: 202 }
          )
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              message_id: "msg-same",
              status: "queued",
              queue_position: 1,
              deduped: true,
            }),
            { status: 202 }
          )
        )
    )

    const { result } = renderHook(() => useDocumentQa(1))
    await act(async () => {
      await result.current.submitQuestion("Same?")
      await result.current.submitQuestion("Same?")
    })

    expect(result.current.messages).toHaveLength(1)
    expect(result.current.focusedMessageId).toBe("msg-same")
  })
})
