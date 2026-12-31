import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter } from "react-router-dom"
import { beforeEach, describe, expect, it } from "vitest"

import { VisualPrefsProvider } from "@/shared/components/visual-prefs-provider"
import { VisualPrefsSheet } from "@/shared/components/visual-prefs-sheet"
import { DEFAULT_VISUAL_PREFS, VISUAL_PREFS_STORAGE_KEY } from "@/shared/lib/visual-prefs-storage"

describe("VisualPrefsSheet", () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.className = ""
  })

  it("opens from the Display button, updates preferences, and resets to defaults", async () => {
    const user = userEvent.setup()

    render(
      <MemoryRouter>
        <VisualPrefsProvider>
          <VisualPrefsSheet />
        </VisualPrefsProvider>
      </MemoryRouter>
    )

    await user.click(screen.getByRole("button", { name: /display preferences/i }))
    const dialog = screen.getByRole("dialog")
    expect(dialog).toBeInTheDocument()
    expect(dialog).toHaveAttribute("data-side", "left")
    expect(screen.getByText("Resource")).toBeInTheDocument()
    expect(screen.getByText("Summary")).toBeInTheDocument()
    expect(screen.getByText(/Quiet reading begins/i)).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Sepia" }))
    await user.click(screen.getByRole("button", { name: "Sage" }))
    await user.click(screen.getByRole("button", { name: "Large" }))
    await user.click(
      within(screen.getByRole("group", { name: "Density" })).getByRole("button", {
        name: "Compact",
      })
    )
    await user.click(screen.getByRole("button", { name: "Reduced" }))

    expect(document.documentElement.dataset.preset).toBe("sepia")
    expect(document.documentElement.dataset.accent).toBe("sage")
    expect(document.documentElement.dataset.readingSize).toBe("lg")
    expect(document.documentElement.dataset.density).toBe("compact")
    expect(document.documentElement.dataset.motion).toBe("reduced")

    await user.click(screen.getByRole("button", { name: /reset to defaults/i }))
    expect(JSON.parse(localStorage.getItem(VISUAL_PREFS_STORAGE_KEY) ?? "{}")).toEqual(
      DEFAULT_VISUAL_PREFS
    )
  })
})
