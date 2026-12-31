import { Moon, Sun } from "lucide-react"

import { useTheme } from "@/shared/components/theme-provider"
import { Button } from "@/shared/ui/button"

/**
 * Toggles between Autumn's sunlit light mode and evening dark mode.
 */
export function ThemeToggle() {
  const { theme, setTheme } = useTheme()

  const isDark =
    theme === "dark" ||
    (theme === "system" &&
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches)

  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Switch to light mode (d)" : "Switch to dark mode (d)"}
      onClick={() => setTheme(isDark ? "light" : "dark")}
    >
      {isDark ? (
        <Sun className="size-4" strokeWidth={1.8} aria-hidden="true" />
      ) : (
        <Moon className="size-4" strokeWidth={1.8} aria-hidden="true" />
      )}
    </Button>
  )
}
