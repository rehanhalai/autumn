# Performance Optimization Journal

A running log of performance optimizations across Autumn, with before/after measurements and the exact changes made.

---

## 2026-12-31 — Frontend Code Splitting & Vendor Chunks (`perf/frontend-optimization`)

### Changes
1. **Fixed `SplitWorkspace` lazy loading** in [index.ts](../../apps/web/src/modules/summary/index.ts):
   - Removed the static `SplitWorkspace` re-export so only `App.tsx`'s `lazy()` imports it.
   - Resolved Vite's `INEFFECTIVE_DYNAMIC_IMPORT` warning.
2. **Split vendor chunks** in [vite.config.ts](../../apps/web/vite.config.ts):
   - Added `build.rolldownOptions.output.codeSplitting.groups` for:
     - `react-vendor`: `react`, `react-dom`, `react-router`, `react-router-dom`
     - `markdown-vendor`: `react-markdown`, `remark-*`, `mdast-*`, `micromark*`, `unist-*`, `unified`, `hast-*`, and related helpers

### Before vs After (`pnpm --filter @autumn/web build`)

| Metric | Before | After | Change |
|---|---|---|---|
| Build time | `1.64s` | `1.54s` | `-0.10s` |
| Main `index` chunk | `780.62 kB` (`241.45 kB` gzip) | `237.59 kB` (`74.44 kB` gzip) | `-543.03 kB` (`-69.6%`) |
| `react-vendor` chunk | (bundled in `index`) | `256.96 kB` (`81.63 kB` gzip) | cached separately |
| `markdown-vendor` chunk | (bundled in `index`) | `164.83 kB` (`49.42 kB` gzip) | cached separately |
| `SplitWorkspace` chunk | (stuck in `index`) | `67.26 kB` (`20.54 kB` gzip) | lazy-loaded |
| `input` chunk | (bundled in `index`) | `54.41 kB` (`18.65 kB` gzip) | split automatically |
| `ConceptMapWorkspace` | `24.80 kB` (`8.63 kB` gzip) | `24.94 kB` (`8.68 kB` gzip) | `+0.14 kB` |
| `QuizWorkspace` | `21.18 kB` (`7.56 kB` gzip) | `21.33 kB` (`7.57 kB` gzip) | `+0.15 kB` |
| Vite chunk warnings | 2 warnings (`> 500 kB`, `INEFFECTIVE_DYNAMIC_IMPORT`) | **0 warnings** | Resolved |

---

## 2026-12-31 — Rust-Based React Compiler (`feat/visual-prefs`, merged in PR #2)

### Changes
- Replaced `babel-plugin-react-compiler` with `oxc-transform-react` in `apps/web/package.json`.
- Enabled `react({ compiler: true })` in [vite.config.ts](../../apps/web/vite.config.ts).

### Before vs After (`pnpm --filter @autumn/web build`)

| Metric | Before (no compiler) | After (`oxc-transform-react`) | Diff |
|---|---|---|---|
| Build time | `1.56s` | `1.64s` | `+0.08s` |
| `index` chunk | `747.29 kB` (`230.11 kB` gzip) | `780.62 kB` (`241.45 kB` gzip) | `+33.33 kB` (`+11.34 kB` gzip) |
| `ConceptMapWorkspace` | `17.38 kB` (`5.52 kB` gzip) | `24.80 kB` (`8.63 kB` gzip) | `+7.42 kB` (`+3.11 kB` gzip) |
| `QuizWorkspace` | `14.96 kB` (`4.75 kB` gzip) | `21.18 kB` (`7.56 kB` gzip) | `+6.22 kB` (`+2.81 kB` gzip) |
| Unit tests | `17.16s` (`14/14` files, `39/39` tests) | `17.05s` (`14/14` files, `39/39` tests) | `-0.11s` |
