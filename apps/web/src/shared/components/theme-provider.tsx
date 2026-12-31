import * as React from "react"

import { VisualPrefsProvider, useVisualPrefs } from "@/shared/components/visual-prefs-provider"
import type { ColorMode } from "@/shared/lib/visual-prefs-storage"

type Theme = ColorMode

type ThemeProviderProps = {
  children: React.ReactNode
}

export function ThemeProvider({ children }: ThemeProviderProps) {
  return <VisualPrefsProvider>{children}</VisualPrefsProvider>
}

export function useTheme() {
  const { prefs, resolvedTheme, updatePrefs } = useVisualPrefs()

  const setTheme = React.useCallback(
    (nextTheme: Theme) => {
      updatePrefs({ colorMode: nextTheme })
    },
    [updatePrefs]
  )

  return {
    theme: prefs.colorMode,
    resolvedTheme,
    setTheme,
  }
}
