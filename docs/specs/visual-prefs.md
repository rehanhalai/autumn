# Visual & Reading Preferences Spec (v1)

Status: Draft (awaiting approval before implementation)
Branch target: `feat/visual-prefs`

## 1. Goal

Let users customize Autumn's colors, reading typography, spacing, layout density, sidebar default, and motion, persisted locally in `localStorage` across reloads with zero flash of unstyled theme (FOUC).

Also align `:root` and `.dark` in `apps/web/src/index.css` with Autumn's true tokens from `docs/design/design-system.md` (currently default grayscale `oklch` placeholders).

## 2. v1 Scope

| Setting | Key | Values | Default | Scope |
|---|---|---|---|---|
| Color mode | `colorMode` | `"light" \| "dark" \| "system"` | `"system"` | Whole app |
| Theme preset | `preset` | `"default" \| "sepia" \| "high-contrast"` | `"default"` | Whole app |
| Accent color | `accent` | `"sienna" \| "sage" \| "ochre"` | `"sienna"` | Whole app (`--primary`, `--primary-foreground`, `--primary-container`, `--on-primary-container`, `--ring`) |
| Reading font | `readingFont` | `"serif" \| "sans" \| "mono" \| "accessible"` | `"serif"` | Reading surfaces only |
| Reading font size | `readingSize` | `"sm" \| "md" \| "lg" \| "xl"` | `"md"` | Reading surfaces only |
| Reading spacing | `readingSpacing` | `"compact" \| "comfortable" \| "spacious"` | `"comfortable"` | Reading surfaces only (line height + letter spacing) |
| Reading width | `readingWidth` | `"narrow" \| "medium" \| "wide"` | `"medium"` | Reading surfaces only (`max-width`) |
| Sidebar default | `sidebarDefault` | `"expanded" \| "collapsed" \| "auto"` | `"auto"` | Desktop shell (mobile keeps offcanvas sheet) |
| Density | `density` | `"compact" \| "comfortable"` | `"comfortable"` | Workspace padding, cards, lists |
| Reduced motion | `motion` | `"system" \| "reduced"` | `"system"` | Whole app (never overrides OS `prefers-reduced-motion: reduce`) |

Included conveniences:
- **Reset to defaults**: One-click button restoring all fields above.
- **Inline preview sample**: Compact sample passage inside the preferences drawer styled by the active `--reading-*` tokens.
- **Keyboard shortcuts**:
  - `d`: toggle light/dark (existing behavior).
  - `+` or `=`: increase `readingSize` by one step.
  - `-`: decrease `readingSize` by one step.
  - Ignore shortcuts when focus is in an editable target (`input`, `textarea`, `select`, `contenteditable`) or when `Ctrl`, `Cmd`, or `Alt` is pressed (never hijack browser zoom).
- **Pre-paint bootstrap script**: Tiny synchronous `<script>` in `apps/web/index.html` to apply `.light`/`.dark` and `data-*` attributes on `<html>` before first paint.

## 3. Explicit Non-Goals (Deferred to v2)

- Free-form hex color picker for accents or custom themes.
- Extra presets (`paper`, `midnight`).
- Independent UI font selector (reading font applies only to reading surfaces).
- Separate line height and letter spacing sliders.
- Backend API / database persistence (v1 only establishes the storage adapter interface).
- One-time migration from legacy `localStorage["theme"]` (clean cut).

## 4. Storage Schema & Future DB Sync

Single versioned key in `localStorage`: `autumn.visualPrefs.v1`.

```ts
export interface VisualPrefs {
  version: 1
  colorMode: "light" | "dark" | "system"
  preset: "default" | "sepia" | "high-contrast"
  accent: "sienna" | "sage" | "ochre"
  readingFont: "serif" | "sans" | "mono" | "accessible"
  readingSize: "sm" | "md" | "lg" | "xl"
  readingSpacing: "compact" | "comfortable" | "spacious"
  readingWidth: "narrow" | "medium" | "wide"
  sidebarDefault: "expanded" | "collapsed" | "auto"
  density: "compact" | "comfortable"
  motion: "system" | "reduced"
}
```

Rules:
- Replace `localStorage["theme"]` completely with `autumn.visualPrefs.v1`.
- Validate every field on read; fall back to `DEFAULT_VISUAL_PREFS` per invalid/missing field so corrupted JSON never crashes the app.
- Wrap persistence behind a small `VisualPrefsStorage` interface (`load()`, `save(prefs)`, `clear()`). v1 ships `localStoragePrefsStorage`; future auth/DB sync swaps or layers an API adapter without changing UI components.
- Sync across browser tabs via the `storage` event on `autumn.visualPrefs.v1`.
- Keep `useTheme()` exported from `theme-provider.tsx` (or re-exported as a thin wrapper) so existing consumers like `ThemeToggle` continue working cleanly.

## 5. CSS Token Architecture (Tailwind v4 + `shadcn/ui`)

Use `.light` / `.dark` on `<html>` strictly for polarity, and independent `data-*` attributes for all other axes:

| Attribute on `<html>` | Controlled CSS variables |
|---|---|
| `.light` / `.dark` | Polarity base tokens (Autumn Default from `docs/design/design-system.md`) |
| `data-preset="default \| sepia \| high-contrast"` | Surface, ink, muted, border, highlight tokens for both light and dark |
| `data-accent="sienna \| sage \| ochre"` | `--primary`, `--primary-foreground`, `--primary-container`, `--on-primary-container`, `--ring` (with darkened/brightened values under `data-preset="high-contrast"`) |
| `data-reading-font="serif \| sans \| mono \| accessible"` | `--reading-font-family` |
| `data-reading-size="sm \| md \| lg \| xl"` | `--reading-font-size`, `--reading-heading-scale` |
| `data-reading-spacing="compact \| comfortable \| spacious"` | `--reading-line-height`, `--reading-letter-spacing` |
| `data-reading-width="narrow \| medium \| wide"` | `--reading-max-width` |
| `data-density="compact \| comfortable"` | `--density-pane-padding`, `--density-card-padding`, `--density-list-gap` |
| `data-motion="system \| reduced"` | Forces animation/transition durations to `0.01ms` when `"reduced"` (same rule as `@media (prefers-reduced-motion: reduce)`) |

### Verified Palette Tokens (WCAG AA/AAA)

All pairs below were verified with WCAG relative luminance contrast checks:

| Preset | Mode | `--background` | `--card` | `--foreground` | `--muted-foreground` | `--border` | Contrast (fg/bg, muted/bg) |
|---|---|---|---|---|---|---|---|
| `default` | Light | `#FFFBF7` | `#FFFFFF` | `#211A14` | `#56433C` | `#DCC1B8` | 16.68:1, 9.01:1 |
| `default` | Dark | `#19120C` | `#211A14` | `#EFE0D5` | `#DCC1B8` | `#56433C` | 14.38:1, 10.91:1 |
| `sepia` | Light | `#F4ECD8` | `#FAF4E6` | `#3B2F20` | `#62523E` | `#D8C9AA` | 11.05:1, 6.38:1 |
| `sepia` | Dark | `#211B13` | `#2B2319` | `#E6D9C2` | `#B9A98D` | `#4A3E2E` | 12.24:1, 7.41:1 |
| `high-contrast` | Light | `#FFFFFF` | `#FFFFFF` | `#000000` | `#222222` | `#333333` | 21.00:1, 15.91:1 |
| `high-contrast` | Dark | `#000000` | `#0A0A0A` | `#FFFFFF` | `#E0E0E0` | `#A8A8A8` | 21.00:1, 15.91:1 |

Accent pairs (`--primary` / `--primary-foreground`):

| Accent | Default & Sepia Light | Default & Sepia Dark | High Contrast Light | High Contrast Dark |
|---|---|---|---|---|
| `sienna` | `#7B2C07` / `#FFFFFF` (9.52:1) | `#FFB59A` / `#5A1B00` (7.75:1) | `#631F00` / `#FFFFFF` (12.16:1) | `#FFCCBA` / `#2E0B00` (12.54:1) |
| `sage` | `#506448` / `#FFFFFF` (6.45:1) | `#B7CDAB` / `#23351D` (7.72:1) | `#2B4022` / `#FFFFFF` (11.30:1) | `#CFE6C3` / `#101E0B` (13.00:1) |
| `ochre` | `#8B5000` / `#FFFFFF` (6.47:1) | `#FFB872` / `#4A2800` (7.75:1) | `#6B3B00` / `#FFFFFF` (9.33:1) | `#FFD09C` / `#291400` (12.35:1) |

(On Sepia Light, use `#44573C` for `sage` and `#7A4500` for `ochre` so `--primary` links/text keep >= 6.6:1 contrast against `#F4ECD8`.)

### Reading Scale Tokens

- **Font families**:
  - `serif`: `"Crimson Pro Variable", Georgia, serif` (already bundled)
  - `sans`: `"Commissioner Variable", system-ui, sans-serif` (already bundled)
  - `mono`: `"Source Code Pro Variable", monospace` (already bundled)
  - `accessible`: `"Atkinson Hyperlegible", "Commissioner Variable", sans-serif` (add `@fontsource/atkinson-hyperlegible` and lazy-load via dynamic `import()` only when selected so initial bundle stays small and offline support works)
- **Font sizes** (scoped to reading surfaces, never `html { font-size }`):
  - `sm`: `0.9375rem` (15px)
  - `md`: `1.0625rem` (17px)
  - `lg`: `1.1875rem` (19px)
  - `xl`: `1.375rem` (22px)
- **Spacing presets**:
  - `compact`: line-height `1.45`, letter-spacing `0em`
  - `comfortable`: line-height `1.65`, letter-spacing `0.005em`
  - `spacious`: line-height `1.85`, letter-spacing `0.02em`
- **Content widths**:
  - `narrow`: `58ch`
  - `medium`: `72ch`
  - `wide`: `100%`

## 6. UI & Component Touchpoints

| File | Change |
|---|---|
| `apps/web/index.html` | Add tiny inline pre-paint script reading `autumn.visualPrefs.v1` and applying `.light`/`.dark` + `data-*` attributes on `<html>`. |
| `apps/web/src/index.css` | Replace grayscale `:root`/`.dark` tokens with Autumn tokens; add `data-preset`, `data-accent`, `data-reading-*`, `data-density`, `data-motion` CSS rules. Align `--font-sans` with `Commissioner Variable`. |
| `apps/web/src/shared/lib/visual-prefs-storage.ts` | New typed schema, defaults, validator, `VisualPrefsStorage` interface, and `localStorage` adapter. |
| `apps/web/src/shared/components/visual-prefs-provider.tsx` | New provider managing state, DOM attribute application, lazy-loading Atkinson Hyperlegible, `storage` cross-tab sync, and `d`/`+`/`=`/`-` shortcuts. |
| `apps/web/src/shared/components/theme-provider.tsx` | Keep `useTheme()` exported (delegating to `VisualPrefsProvider`) or update consumers cleanly. |
| `apps/web/src/shared/components/visual-prefs-sheet.tsx` | Slide-over `Sheet` drawer using existing `apps/web/src/shared/ui/sheet.tsx`, containing all v1 controls, inline reading preview sample, and Reset button. |
| `apps/web/src/shared/components/app-shell.tsx` | Add Display trigger button next to `ThemeToggle` (sidebar footer + mobile header). Wire `sidebarDefault` into `SidebarProvider`. Apply density variables on shell/pane containers. |
| `apps/web/src/modules/summary/components/MarkdownView.tsx` | Replace hardcoded reading prose `text-sm/relaxed` with reading surface tokens (`--reading-font-family`, `--reading-font-size`, `--reading-line-height`, `--reading-letter-spacing`, `--reading-max-width`). |
| `apps/web/src/app/App.tsx` | Wrap app in `VisualPrefsProvider` instead of standalone `ThemeProvider`. |

## 7. Verification Plan

After implementation:
1. Unit tests (`vitest`) for:
   - Storage validation, corrupted JSON fallback, and reset.
   - `VisualPrefsProvider` DOM attributes, cross-tab `storage` events, and keyboard shortcuts (`d`, `+`, `=`, `-`, ignored in inputs and with modifiers).
   - `VisualPrefsSheet` interactions (changing preset/accent/font/size/spacing/width/sidebar/density/motion and reset).
   - `ThemeToggle` staying reactive to `system` preference changes.
2. Run `pnpm check` from repo root (lint, format check, typecheck, unit tests).
3. Manual visual check across Light/Dark x Default/Sepia/High Contrast, all 3 accents, Atkinson Hyperlegible lazy load, FOUC-free reload, and reduced motion.
