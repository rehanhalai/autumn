---
name: "Autumn"
description: "A warm, focused, editorial design system for Autumn, an AI reading companion, supporting sunlit light mode and evening dark mode."
---

## Overview

Autumn is a calm, editorial reading and study environment designed to feel like a quiet study desk—combining the focus of long-form print with the structured clarity of Notion and Readwise. The interface stays out of the way of the text: warm paper surfaces, crisp ink typography, and restrained autumn-leaf accents guide attention without visual noise.

Designed for deep readers, researchers, and lifelong learners, Autumn pairs a generous reading serif with a crisp humanist sans-serif and subtle spatial cues. Rather than gamified clutter or heavy drop shadows, hierarchy comes from tonal paper layers, hairline borders, and purposeful warm highlights.

## Colors

The palette supports both a sunlit **light mode** (warm parchment paper and deep espresso ink) and a calm **dark mode** (deep walnut-espresso surfaces `#19120C` with warm cream ink `#EFE0D5` and softened terracotta `#FFB59A` for comfortable evening reading). **Burnt Sienna** serves as the primary action and citation accent, balanced by **Moss Sage** for secondary study states and **Harvest Ochre** for streaks, highlights, and mastery cues.

- **Primary (Burnt Sienna):** Used for primary actions, active source citation badges (`[S4]`), and focused reading states.
- **Secondary (Moss Sage):** Used for mastery indicators, concept map connections, and calm confirmation states.
- **Tertiary (Harvest Ochre):** Used sparingly for daily streak badges, XP progress fills, and warm sentence highlights.
- **Surfaces & Ink:** Layered warm paper tones (`surface` through `surface-container-highest`) separate the summary pane, original text pane, and floating study cards without heavy shadows.

```yaml
colors:
  light:
    primary: "#7B2C07"
    on-primary: "#FFFFFF"
    primary-container: "#FFDBCE"
    on-primary-container: "#5A1B00"
    secondary: "#506448"
    on-secondary: "#FFFFFF"
    secondary-container: "#D2E9C6"
    on-secondary-container: "#23351D"
    tertiary: "#8B5000"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#FFEEE1"
    on-tertiary-container: "#4A2800"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#410002"
    background: "#FFFBF7"
    on-background: "#211A14"
    surface: "#FFF8F5"
    on-surface: "#211A14"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#FFF1E7"
    surface-container: "#FAEBE0"
    surface-container-high: "#F4E5DA"
    surface-container-highest: "#EFE0D5"
    on-surface-variant: "#56433C"
    outline: "#89726A"
    outline-variant: "#DCC1B8"
    highlight-amber: "#FDE8CD"
    highlight-sage: "#E1EEDB"
    highlight-sienna: "#FBE0D6"
  dark:
    primary: "#FFB59A"
    on-primary: "#5A1B00"
    primary-container: "#9A431E"
    on-primary-container: "#FFFFFF"
    secondary: "#B7CDAB"
    on-secondary: "#23351D"
    secondary-container: "#3B4E34"
    on-secondary-container: "#E1F8D4"
    tertiary: "#FFB872"
    on-tertiary: "#4A2800"
    tertiary-container: "#8A4F00"
    on-tertiary-container: "#FFEEE1"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#19120C"
    on-background: "#EFE0D5"
    surface: "#19120C"
    on-surface: "#EFE0D5"
    surface-container-lowest: "#130D07"
    surface-container-low: "#211A14"
    surface-container: "#261E17"
    surface-container-high: "#302821"
    surface-container-highest: "#3C332C"
    on-surface-variant: "#DCC1B8"
    outline: "#A48C83"
    outline-variant: "#56433C"
    highlight-amber: "#4D3418"
    highlight-sage: "#2A3B24"
    highlight-sienna: "#522514"
```

## Typography

Autumn pairs **Crimson Pro**—a high-legibility Old Style Garalde serif—for document titles and long-form reading passages with **Commissioner**, a clean humanist sans-serif, for UI controls, navigation, and flashcard prompts. **Source Code Pro** handles inline source badges (`[S4]`), keyboard shortcuts, and tabular progress metrics.

- **Reading passages** (`reading-lg`, `reading-md`) use generous 1.65–1.7 line height and comfortable measure (58–68 characters per line) to reduce eye strain during extended sessions.
- **UI & Badges** (`label-lg`, `label-md`, `label-sm`) use tight, crisp sans-serif sizing with subtle tracking for effortless scanning.

```yaml
typography:
  display-lg:
    fontFamily: "Crimson Pro"
    fontSize: 40px
    fontWeight: 600
    lineHeight: 46px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Crimson Pro"
    fontSize: 30px
    fontWeight: 600
    lineHeight: 36px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Crimson Pro"
    fontSize: 28px
    fontWeight: 600
    lineHeight: 34px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Crimson Pro"
    fontSize: 22px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: 0px
  reading-lg:
    fontFamily: "Crimson Pro"
    fontSize: 19px
    fontWeight: 400
    lineHeight: 32px
    letterSpacing: 0px
  reading-md:
    fontFamily: "Crimson Pro"
    fontSize: 17px
    fontWeight: 400
    lineHeight: 28px
    letterSpacing: 0px
  title-md:
    fontFamily: "Commissioner"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  title-sm:
    fontFamily: "Commissioner"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  body-md:
    fontFamily: "Commissioner"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 22px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Commissioner"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 19px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Commissioner"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Commissioner"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Commissioner"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 14px
    letterSpacing: 0.3px
  mono-sm:
    fontFamily: "Source Code Pro"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

Autumn uses a **Split-Pane Editorial Grid** on desktop (`1280px+`) where the AI summary and study tools occupy a calm 40–45% left column (`surface-container-low`) and the original source text sits in a focused 55–60% right column (`surface-container-lowest`) separated by a 1px `outline-variant` hairline. On tablet and mobile, panes stack or switch via segmented tabs with `16px`–`24px` page margins.

A strict **4px / 8px spacing scale** governs all padding and gaps. Component-internal padding (`space-2`, `space-3`, `space-4`) stays distinct from pane and section rhythm (`space-6`, `space-8`, `space-12`).

```yaml
spacing:
  space-1: 4px
  space-2: 8px
  space-3: 12px
  space-4: 16px
  space-5: 20px
  space-6: 24px
  space-8: 32px
  space-12: 48px
  pane-gap: 24px
  page-margin: 32px
```

## Elevation & Depth

Autumn avoids heavy drop shadows in favor of **tonal paper layering** and **hairline borders** (`1px solid outline-variant`).

- **Base Reading Canvas:** Uses `surface-container-lowest` (`#FFFFFF`) for the primary document to maximize ink contrast, while the AI summary sidebar sits on `surface-container-low` (`#FFF1E7`).
- **Interactive Cards & Concept Nodes:** Sit on `surface-container-lowest` with a `1px` `outline-variant` border and a barely perceptible warm ambient shadow (`0 1px 3px rgba(33, 26, 20, 0.04)`).
- **Popovers & Active Citation Previews:** Use `0 8px 24px -4px rgba(33, 26, 20, 0.08)` with a `1px` `outline-variant` border to float cleanly over text without harshness.

## Shapes

Corner radii are soft, bookish, and restrained—never pill-heavy except for inline badges and progress tracks.

- **Cards, Flashcards & Concept Nodes:** `md` (`10px`) or `lg` (`14px`) for approachable, tactile containment.
- **Buttons, Inputs & Highlight Chips:** `DEFAULT` (`6px`) or `sm` (`4px`) for crisp editorial alignment.
- **Source Badges (`[S4]`), Streak Pills & XP Tracks:** `full` (`9999px`) or `sm` (`4px` for inline bracketed citations).

```yaml
rounded:
  sm: 4px
  DEFAULT: 6px
  md: 10px
  lg: 14px
  xl: 20px
  full: 9999px
```

## Motion & Micro-interaction

Motion in Autumn feels like turning a page or highlighting a margin note—quiet, swift, and never distracting from reading.

- **Interactive Feedback:** Source badge hovers, sentence highlight transitions, and button presses settle in `120ms` so clicking `[S4]` to jump to a passage feels immediate.
- **Card & Flashcard Reveals:** Cloze answer reveals and quiz feedback expand smoothly over `220ms` with an ease-out curve.
- **Restraint:** No bouncing, pulsing, or looping animations on streak badges or XP bars. Honour `prefers-reduced-motion`.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  card-reveal:
    duration: 220ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  pane-scroll:
    duration: 300ms
    delay: 0ms
    timingFunction: cubic-bezier(0.25, 0.1, 0.25, 1)
```

## Voice & Content Strategy

- **Tone of Voice:** Thoughtful, concise, and encouraging—like a knowledgeable reading partner leaving margin notes. Avoids overly chipper gamification ("Awesome job!!") or robotic AI phrasing ("As an AI...").
- **Capitalisation:** Sentence case across all headings, buttons, badges, and flashcard prompts (e.g., _"Reveal answer"_, _"Daily streak"_).
- **Terminology:** Use _Source_ (not _Reference_ or _Citation link_), _Passage_ (not _Chunk_), _Note_ (not _Annotation_), and _Recall_ (not _Quiz game_).
- **Button & Action Labels:** Clear verb-first actions (_"Reveal answer"_, _"Jump to source"_, _"Mark as known"_), paired with keyboard shortcut hints where helpful (`Space`, `1–4`).
- **Numbers & Metrics:** Use compact, tabular numerals for streaks (`7d streak`), XP (`140 / 200 XP`), and source indices (`[S4]`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Concept Map** → `@components/concept-map.html` — `concept-map-default`
- **Progress Bar** → `@components/progress-bar.html` — `progress-bar-default`
- **Reading Pane** → `@components/reading-pane.html` — `reading-pane-default`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
