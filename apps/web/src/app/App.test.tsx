import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { App } from "@/app/App"

describe("Autumn workspace", () => {
  beforeEach(() => {
    vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const url = typeof input === "string" ? input : input.toString()
      if (url.includes("/api/score")) {
        return Promise.resolve(
          new Response(JSON.stringify({ score: 7, total_answered: 10 }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          })
        )
      }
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

  it("renders Autumn sidebar brand, total score, and empty workspace state", async () => {
    window.history.pushState({}, "", "/")
    render(<App />)

    expect(screen.getAllByText("Autumn").length).toBeGreaterThanOrEqual(1)
    expect(
      await screen.findByRole("heading", { name: "What would you like to summarize?" })
    ).toBeInTheDocument()
    const scoreRow = await screen.findByLabelText("Total score")
    expect(within(scoreRow).getByText("7")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /start new/i })).toBeInTheDocument()
    expect(screen.queryByText(/api health/i)).not.toBeInTheDocument()
  })

  it("fails quietly in sidebar when GET /api/score errors", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const url = typeof input === "string" ? input : input.toString()
      if (url.includes("/api/score")) {
        return Promise.resolve(new Response("server error", { status: 500 }))
      }
      if (url.includes("/api/documents")) {
        return Promise.resolve(
          new Response(JSON.stringify([]), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          })
        )
      }
      return Promise.resolve(new Response(JSON.stringify({}), { status: 200 }))
    })

    window.history.pushState({}, "", "/")
    render(<App />)

    expect(
      await screen.findByRole("heading", { name: "What would you like to summarize?" })
    ).toBeInTheDocument()
    const scoreRow = screen.getByLabelText("Total score")
    expect(within(scoreRow).getByText("—")).toBeInTheDocument()
  })

  it("routes directly to the quiz page and updates total score live on check", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const url = typeof input === "string" ? input : input.toString()
      if (url.includes("/api/score")) {
        return Promise.resolve(
          new Response(JSON.stringify({ score: 2, total_answered: 3 }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          })
        )
      }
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
      if (url.includes("/api/cards/1/check")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              correct: true,
              expected_answer: "Recall",
              match_score: 1.0,
              already_scored: false,
              score: 3,
              total_answered: 4,
            }),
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
    const scoreRow = screen.getByLabelText("Total score")
    expect(within(scoreRow).getByText("2")).toBeInTheDocument()
    expect(screen.getByRole("img", { name: /companion/i })).toHaveAttribute(
      "src",
      "/images/companion/judging.webp"
    )

    const input = screen.getByRole("textbox", { name: /your answer/i })
    await userEvent.type(input, "Recall")
    await userEvent.click(screen.getByRole("button", { name: /submit answer/i }))
    expect(await within(scoreRow).findByText("3")).toBeInTheDocument()
  })
})
