import { act, fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it } from "vitest"

import { VisualPrefsProvider, useVisualPrefs } from "@/shared/components/visual-prefs-provider"
import { DEFAULT_VISUAL_PREFS, VISUAL_PREFS_STORAGE_KEY } from "@/shared/lib/visual-prefs-storage"
import { Button } from "@/shared/ui/button"
import { Input } from "@/shared/ui/input"

function Probe() {
  const { prefs, updatePrefs, resetPrefs } = useVisualPrefs()
  return (
    <div>
      <span data-testid="state">{JSON.stringify(prefs)}</span>
      <Button type="button" onClick={() => updatePrefs({ preset: "sepia", accent: "sage" })}>
        Sepia Sage
      </Button>
      <Button type="button" onClick={() => resetPrefs()}>
        Reset
      </Button>
      <Input aria-label="Editor" type="text" />
    </div>
  )
}

describe("VisualPrefsProvider", () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.className = ""
    document.documentElement.removeAttribute("data-preset")
    document.documentElement.removeAttribute("data-accent")
    document.documentElement.removeAttribute("data-reading-font")
    document.documentElement.removeAttribute("data-reading-size")
    document.documentElement.removeAttribute("data-reading-spacing")
    document.documentElement.removeAttribute("data-reading-width")
    document.documentElement.removeAttribute("data-density")
    document.documentElement.removeAttribute("data-motion")
  })

  it("applies default theme class and data attributes to <html>", () => {
    render(
      <VisualPrefsProvider>
        <Probe />
      </VisualPrefsProvider>
    )

    const root = document.documentElement
    expect(root.classList.contains("light") || root.classList.contains("dark")).toBe(true)
    expect(root.dataset.preset).toBe("default")
    expect(root.dataset.accent).toBe("sienna")
    expect(root.dataset.readingFont).toBe("serif")
    expect(root.dataset.readingSize).toBe("md")
    expect(root.dataset.readingSpacing).toBe("comfortable")
    expect(root.dataset.readingWidth).toBe("medium")
    expect(root.dataset.density).toBe("comfortable")
    expect(root.dataset.motion).toBe("system")
  })

  it("updates attributes, persists to localStorage, and resets cleanly", async () => {
    const user = userEvent.setup()
    render(
      <VisualPrefsProvider>
        <Probe />
      </VisualPrefsProvider>
    )

    await user.click(screen.getByRole("button", { name: "Sepia Sage" }))
    expect(document.documentElement.dataset.preset).toBe("sepia")
    expect(document.documentElement.dataset.accent).toBe("sage")
    expect(JSON.parse(localStorage.getItem(VISUAL_PREFS_STORAGE_KEY) ?? "{}").preset).toBe("sepia")

    await user.click(screen.getByRole("button", { name: "Reset" }))
    expect(document.documentElement.dataset.preset).toBe("default")
    expect(JSON.parse(localStorage.getItem(VISUAL_PREFS_STORAGE_KEY) ?? "{}")).toEqual(
      DEFAULT_VISUAL_PREFS
    )
  })

  it("handles d, +, =, - keyboard shortcuts and ignores inputs or modifiers", () => {
    render(
      <VisualPrefsProvider>
        <Probe />
      </VisualPrefsProvider>
    )

    const root = document.documentElement
    expect(root.dataset.readingSize).toBe("md")

    fireEvent.keyDown(window, { key: "+" })
    expect(root.dataset.readingSize).toBe("lg")

    fireEvent.keyDown(window, { key: "=" })
    expect(root.dataset.readingSize).toBe("xl")

    // Clamped at xl
    fireEvent.keyDown(window, { key: "+" })
    expect(root.dataset.readingSize).toBe("xl")

    fireEvent.keyDown(window, { key: "-" })
    expect(root.dataset.readingSize).toBe("lg")

    // Ignore when modifier held (preserve browser zoom)
    fireEvent.keyDown(window, { key: "-", ctrlKey: true })
    expect(root.dataset.readingSize).toBe("lg")

    // Ignore inside editable targets
    const input = screen.getByRole("textbox", { name: "Editor" })
    fireEvent.keyDown(input, { key: "-" })
    expect(root.dataset.readingSize).toBe("lg")

    // Toggle light/dark with d
    const wasDark = root.classList.contains("dark")
    fireEvent.keyDown(window, { key: "d" })
    expect(root.classList.contains("dark")).toBe(!wasDark)
  })

  it("syncs preferences across tabs via storage events", () => {
    render(
      <VisualPrefsProvider>
        <Probe />
      </VisualPrefsProvider>
    )

    const next = {
      ...DEFAULT_VISUAL_PREFS,
      preset: "high-contrast" as const,
      density: "compact" as const,
    }
    act(() => {
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: VISUAL_PREFS_STORAGE_KEY,
          newValue: JSON.stringify(next),
          storageArea: localStorage,
        })
      )
    })

    expect(document.documentElement.dataset.preset).toBe("high-contrast")
    expect(document.documentElement.dataset.density).toBe("compact")
  })
})
