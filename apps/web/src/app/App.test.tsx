import { render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { App } from "@/app/App"

describe("Autumn starter", () => {
  beforeEach(() => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ status: "ok", app: "Autumn API", version: "0.1.0" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    )
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("renders starter heading and API health status", async () => {
    render(<App />)

    expect(screen.getByRole("heading", { name: "Autumn" })).toBeInTheDocument()
    expect(await screen.findByText("API health: ok")).toBeInTheDocument()
  })
})
