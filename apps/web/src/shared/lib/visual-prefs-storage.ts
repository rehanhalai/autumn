export type ColorMode = "light" | "dark" | "system"
export type ThemePreset = "default" | "sepia" | "high-contrast"
export type AccentColor = "sienna" | "sage" | "ochre"
export type ReadingFont = "serif" | "sans" | "mono" | "accessible"
export type ReadingSize = "sm" | "md" | "lg" | "xl"
export type ReadingSpacing = "compact" | "comfortable" | "spacious"
export type ReadingWidth = "narrow" | "medium" | "wide"
export type SidebarDefault = "expanded" | "collapsed" | "auto"
export type Density = "compact" | "comfortable"
export type MotionPreference = "system" | "reduced"

export interface VisualPrefs {
  version: 1
  colorMode: ColorMode
  preset: ThemePreset
  accent: AccentColor
  readingFont: ReadingFont
  readingSize: ReadingSize
  readingSpacing: ReadingSpacing
  readingWidth: ReadingWidth
  sidebarDefault: SidebarDefault
  density: Density
  motion: MotionPreference
}

export interface VisualPrefsStorage {
  load: () => VisualPrefs
  save: (prefs: VisualPrefs) => void
  clear: () => void
}

export const VISUAL_PREFS_STORAGE_KEY = "autumn.visualPrefs.v1"

export const COLOR_MODES: readonly ColorMode[] = ["light", "dark", "system"]
export const THEME_PRESETS: readonly ThemePreset[] = ["default", "sepia", "high-contrast"]
export const ACCENT_COLORS: readonly AccentColor[] = ["sienna", "sage", "ochre"]
export const READING_FONTS: readonly ReadingFont[] = ["serif", "sans", "mono", "accessible"]
export const READING_SIZES: readonly ReadingSize[] = ["sm", "md", "lg", "xl"]
export const READING_SPACINGS: readonly ReadingSpacing[] = ["compact", "comfortable", "spacious"]
export const READING_WIDTHS: readonly ReadingWidth[] = ["narrow", "medium", "wide"]
export const SIDEBAR_DEFAULTS: readonly SidebarDefault[] = ["expanded", "collapsed", "auto"]
export const DENSITIES: readonly Density[] = ["compact", "comfortable"]
export const MOTION_PREFERENCES: readonly MotionPreference[] = ["system", "reduced"]

export const DEFAULT_VISUAL_PREFS: VisualPrefs = {
  version: 1,
  colorMode: "system",
  preset: "default",
  accent: "sienna",
  readingFont: "serif",
  readingSize: "md",
  readingSpacing: "comfortable",
  readingWidth: "medium",
  sidebarDefault: "auto",
  density: "comfortable",
  motion: "system",
}

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === "string" && allowed.includes(value as T) ? (value as T) : fallback
}

export function parseVisualPrefs(raw: string | null): VisualPrefs {
  if (!raw) {
    return { ...DEFAULT_VISUAL_PREFS }
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return { ...DEFAULT_VISUAL_PREFS }
  }

  if (typeof parsed !== "object" || parsed === null) {
    return { ...DEFAULT_VISUAL_PREFS }
  }

  const record = parsed as Record<string, unknown>

  return {
    version: 1,
    colorMode: pick(record.colorMode, COLOR_MODES, DEFAULT_VISUAL_PREFS.colorMode),
    preset: pick(record.preset, THEME_PRESETS, DEFAULT_VISUAL_PREFS.preset),
    accent: pick(record.accent, ACCENT_COLORS, DEFAULT_VISUAL_PREFS.accent),
    readingFont: pick(record.readingFont, READING_FONTS, DEFAULT_VISUAL_PREFS.readingFont),
    readingSize: pick(record.readingSize, READING_SIZES, DEFAULT_VISUAL_PREFS.readingSize),
    readingSpacing: pick(
      record.readingSpacing,
      READING_SPACINGS,
      DEFAULT_VISUAL_PREFS.readingSpacing
    ),
    readingWidth: pick(record.readingWidth, READING_WIDTHS, DEFAULT_VISUAL_PREFS.readingWidth),
    sidebarDefault: pick(
      record.sidebarDefault,
      SIDEBAR_DEFAULTS,
      DEFAULT_VISUAL_PREFS.sidebarDefault
    ),
    density: pick(record.density, DENSITIES, DEFAULT_VISUAL_PREFS.density),
    motion: pick(record.motion, MOTION_PREFERENCES, DEFAULT_VISUAL_PREFS.motion),
  }
}

export const localStoragePrefsStorage: VisualPrefsStorage = {
  load() {
    if (typeof window === "undefined") {
      return { ...DEFAULT_VISUAL_PREFS }
    }
    return parseVisualPrefs(window.localStorage.getItem(VISUAL_PREFS_STORAGE_KEY))
  },
  save(prefs) {
    if (typeof window === "undefined") {
      return
    }
    window.localStorage.setItem(VISUAL_PREFS_STORAGE_KEY, JSON.stringify(prefs))
  },
  clear() {
    if (typeof window === "undefined") {
      return
    }
    window.localStorage.removeItem(VISUAL_PREFS_STORAGE_KEY)
  },
}
