import { RotateCcw, SlidersHorizontal, X } from "lucide-react"
import { useState } from "react"
import { useLocation } from "react-router-dom"

import { useVisualPrefs } from "@/shared/components/visual-prefs-provider"
import type {
  AccentColor,
  ColorMode,
  Density,
  MotionPreference,
  ReadingFont,
  ReadingSize,
  ReadingSpacing,
  ReadingWidth,
  SidebarDefault,
  ThemePreset,
} from "@/shared/lib/visual-prefs-storage"
import { Button } from "@/shared/ui/button"
import { ScrollArea } from "@/shared/ui/scroll-area"
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/shared/ui/sheet"

interface OptionItem<T extends string> {
  value: T
  label: string
}

interface OptionGroupProps<T extends string> {
  label: string
  value: T
  options: readonly OptionItem<T>[]
  onChange: (next: T) => void
}

function OptionGroup<T extends string>({ label, value, options, onChange }: OptionGroupProps<T>) {
  return (
    <fieldset className="flex flex-col gap-1.5" aria-label={label}>
      <legend className="mb-1.5 text-xs font-medium text-muted-foreground">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((option) => (
          <Button
            key={option.value}
            type="button"
            size="sm"
            variant={value === option.value ? "default" : "outline"}
            aria-pressed={value === option.value}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </Button>
        ))}
      </div>
    </fieldset>
  )
}

const COLOR_MODE_OPTIONS: readonly OptionItem<ColorMode>[] = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "System" },
]

const PRESET_OPTIONS: readonly OptionItem<ThemePreset>[] = [
  { value: "default", label: "Default" },
  { value: "sepia", label: "Sepia" },
  { value: "high-contrast", label: "High contrast" },
]

const ACCENT_OPTIONS: readonly OptionItem<AccentColor>[] = [
  { value: "sienna", label: "Sienna" },
  { value: "sage", label: "Sage" },
  { value: "ochre", label: "Ochre" },
]

const FONT_OPTIONS: readonly OptionItem<ReadingFont>[] = [
  { value: "serif", label: "Serif" },
  { value: "sans", label: "Sans" },
  { value: "mono", label: "Mono" },
  { value: "accessible", label: "Accessible" },
]

const SIZE_OPTIONS: readonly OptionItem<ReadingSize>[] = [
  { value: "sm", label: "Small" },
  { value: "md", label: "Medium" },
  { value: "lg", label: "Large" },
  { value: "xl", label: "XL" },
]

const SPACING_OPTIONS: readonly OptionItem<ReadingSpacing>[] = [
  { value: "compact", label: "Compact" },
  { value: "comfortable", label: "Comfortable" },
  { value: "spacious", label: "Spacious" },
]

const WIDTH_OPTIONS: readonly OptionItem<ReadingWidth>[] = [
  { value: "narrow", label: "Narrow" },
  { value: "medium", label: "Medium" },
  { value: "wide", label: "Wide" },
]

const SIDEBAR_OPTIONS: readonly OptionItem<SidebarDefault>[] = [
  { value: "expanded", label: "Expanded" },
  { value: "collapsed", label: "Collapsed" },
  { value: "auto", label: "Auto" },
]

const DENSITY_OPTIONS: readonly OptionItem<Density>[] = [
  { value: "compact", label: "Compact" },
  { value: "comfortable", label: "Comfortable" },
]

const MOTION_OPTIONS: readonly OptionItem<MotionPreference>[] = [
  { value: "system", label: "System" },
  { value: "reduced", label: "Reduced" },
]

interface VisualPrefsSheetProps {
  sidebarCollapsed?: boolean
}

export function VisualPrefsSheet({ sidebarCollapsed = false }: VisualPrefsSheetProps) {
  const { prefs, updatePrefs, resetPrefs } = useVisualPrefs()
  const { pathname } = useLocation()
  const [openedAtPathname, setOpenedAtPathname] = useState<string | null>(null)
  const open = openedAtPathname === pathname

  const handleOpenChange = (nextOpen: boolean) => {
    setOpenedAtPathname(nextOpen ? pathname : null)
  }

  const leftOffsetClass = sidebarCollapsed
    ? "data-[side=left]:md:left-12"
    : "data-[side=left]:md:left-64"

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Display preferences"
            title="Display preferences"
          />
        }
      >
        <SlidersHorizontal className="size-4" aria-hidden="true" />
      </SheetTrigger>

      <SheetContent
        side="left"
        showCloseButton={false}
        showOverlay={false}
        className={`inset-0 h-full w-auto max-w-none flex-row gap-0 border-r-0 bg-background p-0 duration-200 ease-autumn data-[side=left]:right-0 data-[side=left]:w-auto data-[side=left]:data-ending-style:-translate-x-3 data-[side=left]:data-starting-style:-translate-x-3 data-[side=left]:sm:max-w-none ${leftOffsetClass}`}
      >
        <div className="flex size-full min-h-0 shrink-0 flex-col border-r border-border bg-popover md:w-80">
          <SheetHeader className="flex-row items-start justify-between gap-2 border-b border-border p-4">
            <div className="flex flex-col gap-1">
              <SheetTitle>Display &amp; reading</SheetTitle>
              <SheetDescription>
                Saved locally on this device. Shortcuts: d (theme), + / - (text size).
              </SheetDescription>
            </div>
            <SheetClose render={<Button type="button" variant="ghost" size="icon-sm" />}>
              <X className="size-4" aria-hidden="true" />
              <span className="sr-only">Close</span>
            </SheetClose>
          </SheetHeader>

          <ScrollArea className="min-h-0 flex-1 p-4">
            <div className="flex flex-col gap-5 pb-4">
              <OptionGroup
                label="Color mode"
                value={prefs.colorMode}
                options={COLOR_MODE_OPTIONS}
                onChange={(colorMode) => updatePrefs({ colorMode })}
              />
              <OptionGroup
                label="Theme preset"
                value={prefs.preset}
                options={PRESET_OPTIONS}
                onChange={(preset) => updatePrefs({ preset })}
              />
              <OptionGroup
                label="Accent color"
                value={prefs.accent}
                options={ACCENT_OPTIONS}
                onChange={(accent) => updatePrefs({ accent })}
              />
              <OptionGroup
                label="Reading font"
                value={prefs.readingFont}
                options={FONT_OPTIONS}
                onChange={(readingFont) => updatePrefs({ readingFont })}
              />
              <OptionGroup
                label="Reading size"
                value={prefs.readingSize}
                options={SIZE_OPTIONS}
                onChange={(readingSize) => updatePrefs({ readingSize })}
              />
              <OptionGroup
                label="Line spacing"
                value={prefs.readingSpacing}
                options={SPACING_OPTIONS}
                onChange={(readingSpacing) => updatePrefs({ readingSpacing })}
              />
              <OptionGroup
                label="Content width"
                value={prefs.readingWidth}
                options={WIDTH_OPTIONS}
                onChange={(readingWidth) => updatePrefs({ readingWidth })}
              />
              <OptionGroup
                label="Sidebar default"
                value={prefs.sidebarDefault}
                options={SIDEBAR_OPTIONS}
                onChange={(sidebarDefault) => updatePrefs({ sidebarDefault })}
              />
              <OptionGroup
                label="Density"
                value={prefs.density}
                options={DENSITY_OPTIONS}
                onChange={(density) => updatePrefs({ density })}
              />
              <OptionGroup
                label="Motion"
                value={prefs.motion}
                options={MOTION_OPTIONS}
                onChange={(motion) => updatePrefs({ motion })}
              />
            </div>
          </ScrollArea>

          <SheetFooter className="border-t border-border p-4">
            <Button type="button" variant="outline" className="w-full" onClick={resetPrefs}>
              <RotateCcw className="size-4" aria-hidden="true" />
              <span>Reset to defaults</span>
            </Button>
          </SheetFooter>
        </div>

        <section
          aria-label="Live preview"
          className="hidden min-w-0 flex-1 flex-col gap-(--density-pane-padding) overflow-y-auto bg-background p-(--density-pane-padding) md:flex"
        >
          <div className="flex flex-col gap-(--density-list-gap) rounded-lg border border-border bg-card p-(--density-card-padding)">
            <header className="flex items-center justify-between border-b border-border pb-2">
              <span className="text-xs font-medium text-muted-foreground">Resource</span>
              <span className="rounded-sm bg-secondary px-2 py-0.5 text-mono-sm font-mono text-foreground">
                Demo
              </span>
            </header>
            <article className="mx-auto flex w-full reading-surface flex-col gap-(--density-list-gap) text-foreground">
              <h3 className="text-headline-md font-serif text-foreground">
                On Deep Reading and Attention
              </h3>
              <p>
                Quiet reading begins when the page stops competing for your attention. Clear
                margins, balanced line height, and warm paper tones let long passages settle without
                eye strain.
              </p>
              <p className="text-muted-foreground">
                Adjust the font family, text size, spacing, content width, or density on the left to
                see how real source passages respond immediately.
              </p>
            </article>
          </div>

          <div className="flex flex-col gap-(--density-list-gap) rounded-lg border border-border bg-card p-(--density-card-padding)">
            <header className="flex items-center justify-between border-b border-border pb-2">
              <span className="text-xs font-medium text-muted-foreground">Summary</span>
              <span className="rounded-sm bg-primary px-2 py-0.5 text-mono-sm font-mono text-primary-foreground">
                Live
              </span>
            </header>
            <article className="mx-auto flex w-full reading-surface flex-col gap-(--density-list-gap) text-foreground">
              <h3 className="text-base font-semibold text-foreground">Key takeaways</h3>
              <ul className="flex list-disc flex-col gap-(--density-list-gap) pl-5">
                <li>Typography scales only on reading surfaces, keeping navigation steady.</li>
                <li>Presets pair light and dark palettes to preserve readable contrast.</li>
                <li>Accent highlights update primary actions, active states, and badges.</li>
              </ul>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Button type="button" size="sm">
                  Primary action
                </Button>
                <Button type="button" size="sm" variant="secondary">
                  Secondary
                </Button>
              </div>
            </article>
          </div>
        </section>
      </SheetContent>
    </Sheet>
  )
}
