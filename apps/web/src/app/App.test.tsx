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
    render(<App />)

    expect(screen.getAllByText("Autumn").length).toBeGreaterThanOrEqual(1)
    expect(
      await screen.findByRole("heading", { name: "What would you like to summarize?" })
    ).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /start new/i })).toBeInTheDocument()
    expect(screen.queryByText(/api health/i)).not.toBeInTheDocument()
  })
})
