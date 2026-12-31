import * as React from "react"

import {
  DEFAULT_VISUAL_PREFS,
  READING_SIZES,
  VISUAL_PREFS_STORAGE_KEY,
  localStoragePrefsStorage,
  parseVisualPrefs,
  type ColorMode,
  type ReadingSize,
  type VisualPrefs,
  type VisualPrefsStorage,
} from "@/shared/lib/visual-prefs-storage"

type ResolvedTheme = "dark" | "light"

interface VisualPrefsContextValue {
  prefs: VisualPrefs
  resolvedTheme: ResolvedTheme
  updatePrefs: (patch: Partial<Omit<VisualPrefs, "version">>) => void
  resetPrefs: () => void
}

const COLOR_SCHEME_QUERY = "(prefers-color-scheme: dark)"

const VisualPrefsContext = React.createContext<VisualPrefsContextValue | undefined>(undefined)

function getSystemTheme(): ResolvedTheme {
  if (typeof window !== "undefined" && window.matchMedia(COLOR_SCHEME_QUERY).matches) {
    return "dark"
  }
  return "light"
}

function resolveTheme(mode: ColorMode): ResolvedTheme {
  return mode === "system" ? getSystemTheme() : mode
}

function disableTransitionsTemporarily() {
  const style = document.createElement("style")
  style.appendChild(
    document.createTextNode(
      "*,*::before,*::after{-webkit-transition:none!important;transition:none!important}"
    )
  )
  document.head.appendChild(style)

  return () => {
    window.getComputedStyle(document.body)
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        style.remove()
      })
    })
  }
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false
  }
  if (target.isContentEditable) {
    return true
  }
  return Boolean(target.closest("input, textarea, select, [contenteditable='true']"))
}

function stepReadingSize(current: ReadingSize, delta: 1 | -1): ReadingSize {
  const index = READING_SIZES.indexOf(current)
  const nextIndex = Math.min(READING_SIZES.length - 1, Math.max(0, index + delta))
  return READING_SIZES[nextIndex]
}

export function applyVisualPrefsToDom(prefs: VisualPrefs, resolvedTheme: ResolvedTheme): void {
  const root = document.documentElement
  root.classList.remove("light", "dark")
  root.classList.add(resolvedTheme)
  root.dataset.preset = prefs.preset
  root.dataset.accent = prefs.accent
  root.dataset.readingFont = prefs.readingFont
  root.dataset.readingSize = prefs.readingSize
  root.dataset.readingSpacing = prefs.readingSpacing
  root.dataset.readingWidth = prefs.readingWidth
  root.dataset.density = prefs.density
  root.dataset.motion = prefs.motion
}

interface VisualPrefsProviderProps {
  children: React.ReactNode
  storage?: VisualPrefsStorage
  disableTransitionOnChange?: boolean
}

export function VisualPrefsProvider({
  children,
  storage = localStoragePrefsStorage,
  disableTransitionOnChange = true,
}: VisualPrefsProviderProps) {
  const [prefs, setPrefs] = React.useState<VisualPrefs>(() => storage.load())
  const [systemTheme, setSystemTheme] = React.useState<ResolvedTheme>(() => getSystemTheme())

  const resolvedTheme: ResolvedTheme = prefs.colorMode === "system" ? systemTheme : prefs.colorMode

  const updatePrefs = React.useCallback(
    (patch: Partial<Omit<VisualPrefs, "version">>) => {
      setPrefs((current) => {
        const next: VisualPrefs = { ...current, ...patch, version: 1 }
        storage.save(next)
        return next
      })
    },
    [storage]
  )

  const resetPrefs = React.useCallback(() => {
    const next: VisualPrefs = { ...DEFAULT_VISUAL_PREFS }
    storage.save(next)
    setPrefs(next)
  }, [storage])

  React.useEffect(() => {
    const restore =
      disableTransitionOnChange && prefs.motion !== "reduced"
        ? disableTransitionsTemporarily()
        : null
    applyVisualPrefsToDom(prefs, resolvedTheme)
    if (restore) {
      restore()
    }
  }, [disableTransitionOnChange, prefs, resolvedTheme])

  React.useEffect(() => {
    if (prefs.readingFont !== "accessible") {
      return
    }
    void import("@fontsource/atkinson-hyperlegible/400.css")
    void import("@fontsource/atkinson-hyperlegible/700.css")
  }, [prefs.readingFont])

  React.useEffect(() => {
    if (typeof window === "undefined") {
      return undefined
    }
    const mediaQuery = window.matchMedia(COLOR_SCHEME_QUERY)
    const handleChange = () => setSystemTheme(mediaQuery.matches ? "dark" : "light")
    mediaQuery.addEventListener("change", handleChange)
    return () => mediaQuery.removeEventListener("change", handleChange)
  }, [])

  React.useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) {
        return
      }
      if (isEditableTarget(event.target)) {
        return
      }

      const key = event.key
      if (key.toLowerCase() === "d") {
        setPrefs((current) => {
          const nextMode: ColorMode = resolveTheme(current.colorMode) === "dark" ? "light" : "dark"
          const next: VisualPrefs = { ...current, colorMode: nextMode, version: 1 }
          storage.save(next)
          return next
        })
        return
      }

      if (key === "+" || key === "=") {
        setPrefs((current) => {
          const nextSize = stepReadingSize(current.readingSize, 1)
          if (nextSize === current.readingSize) {
            return current
          }
          const next: VisualPrefs = { ...current, readingSize: nextSize, version: 1 }
          storage.save(next)
          return next
        })
        return
      }

      if (key === "-") {
        setPrefs((current) => {
          const nextSize = stepReadingSize(current.readingSize, -1)
          if (nextSize === current.readingSize) {
            return current
          }
          const next: VisualPrefs = { ...current, readingSize: nextSize, version: 1 }
          storage.save(next)
          return next
        })
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [storage])

  React.useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.storageArea !== localStorage || event.key !== VISUAL_PREFS_STORAGE_KEY) {
        return
      }
      setPrefs(parseVisualPrefs(event.newValue))
    }

    window.addEventListener("storage", handleStorage)
    return () => window.removeEventListener("storage", handleStorage)
  }, [])

  const value = React.useMemo<VisualPrefsContextValue>(
    () => ({ prefs, resolvedTheme, updatePrefs, resetPrefs }),
    [prefs, resolvedTheme, updatePrefs, resetPrefs]
  )

  return <VisualPrefsContext.Provider value={value}>{children}</VisualPrefsContext.Provider>
}

export function useVisualPrefs(): VisualPrefsContextValue {
  const context = React.useContext(VisualPrefsContext)
  if (context === undefined) {
    throw new Error("useVisualPrefs must be used within a VisualPrefsProvider")
  }
  return context
}
