import { render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { App } from "@/app/App"

describe("Autumn workspace", () => {
  beforeEach(() => {
    vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const url = typeof input === "string" ? input : input.toString()
      if (url.includes("/api/documents")) {
        return Promise.resolve(
          new Response(JSON.stringify([]), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          })
        )
      }
      return Promise.resolve(
        new Response(JSON.stringify({}), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      )
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("renders Autumn sidebar brand and empty workspace state", async () => {
    window.history.pushState({}, "", "/")
    render(<App />)

    expect(screen.getAllByText("Autumn").length).toBeGreaterThanOrEqual(1)
    expect(
      await screen.findByRole("heading", { name: "What would you like to summarize?" })
    ).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /start new/i })).toBeInTheDocument()
    expect(screen.queryByText(/api health/i)).not.toBeInTheDocument()
  })

  it("routes directly to the quiz page for /documents/:docId/quiz", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const url = typeof input === "string" ? input : input.toString()
      if (url.includes("/api/documents/7/cards")) {
        return Promise.resolve(
          new Response(
            JSON.stringify([
              {
                id: 1,
                doc_id: 7,
                prompt: "_____ improves long term retention.",
                answer: "Recall",
                source_sentence_id: 10,
                source_text: "Recall improves long term retention.",
                status: "active",
              },
            ]),
            { status: 200, headers: { "Content-Type": "application/json" } }
          )
        )
      }
      return Promise.resolve(
        new Response(JSON.stringify([]), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      )
    })

    window.history.pushState({}, "", "/documents/7/quiz")
    render(<App />)

    expect(await screen.findByText("1 / 1")).toBeInTheDocument()
    expect(screen.getByRole("img", { name: /companion/i })).toHaveAttribute(
      "src",
      "/images/companion/judging.webp"
    )
  })
})
