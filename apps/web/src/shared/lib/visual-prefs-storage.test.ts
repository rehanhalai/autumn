import { beforeEach, describe, expect, it } from "vitest"

import {
  DEFAULT_VISUAL_PREFS,
  VISUAL_PREFS_STORAGE_KEY,
  localStoragePrefsStorage,
  parseVisualPrefs,
} from "@/shared/lib/visual-prefs-storage"

describe("visual-prefs-storage", () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it("returns defaults when storage is empty", () => {
    expect(localStoragePrefsStorage.load()).toEqual(DEFAULT_VISUAL_PREFS)
  })

  it("saves and loads valid preferences under autumn.visualPrefs.v1", () => {
    const next = {
      ...DEFAULT_VISUAL_PREFS,
      colorMode: "dark" as const,
      preset: "sepia" as const,
      accent: "sage" as const,
      readingFont: "accessible" as const,
      readingSize: "lg" as const,
      readingSpacing: "spacious" as const,
      readingWidth: "narrow" as const,
      sidebarDefault: "collapsed" as const,
      density: "compact" as const,
      motion: "reduced" as const,
    }

    localStoragePrefsStorage.save(next)

    expect(JSON.parse(localStorage.getItem(VISUAL_PREFS_STORAGE_KEY) ?? "null")).toEqual(next)
    expect(localStoragePrefsStorage.load()).toEqual(next)
  })

  it("falls back to defaults when JSON is corrupted", () => {
    localStorage.setItem(VISUAL_PREFS_STORAGE_KEY, "{not valid json")
    expect(localStoragePrefsStorage.load()).toEqual(DEFAULT_VISUAL_PREFS)
  })

  it("falls back per field for invalid values while keeping valid fields", () => {
    const parsed = parseVisualPrefs(
      JSON.stringify({
        version: 1,
        colorMode: "neon",
        preset: "high-contrast",
        accent: "ochre",
        readingSize: "huge",
      })
    )

    expect(parsed).toEqual({
      ...DEFAULT_VISUAL_PREFS,
      colorMode: "system",
      preset: "high-contrast",
      accent: "ochre",
      readingSize: "md",
    })
  })

  it("clears stored preferences", () => {
    localStoragePrefsStorage.save({ ...DEFAULT_VISUAL_PREFS, preset: "sepia" })
    localStoragePrefsStorage.clear()

    expect(localStorage.getItem(VISUAL_PREFS_STORAGE_KEY)).toBeNull()
    expect(localStoragePrefsStorage.load()).toEqual(DEFAULT_VISUAL_PREFS)
  })
})
