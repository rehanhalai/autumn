import betterTailwindcss from "eslint-plugin-better-tailwindcss"
import tseslint from "typescript-eslint"

const RAW_PALETTE_COLORS =
  "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|white|black"

export default tseslint.config(
  {
    ignores: ["dist", "node_modules", "playwright-report", "test-results"],
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
    },
    plugins: {
      "better-tailwindcss": betterTailwindcss,
    },
    settings: {
      "better-tailwindcss": {
        entryPoint: "src/index.css",
        callees: [
          ["cn", [{ match: "strings" }]],
          ["cva", [{ match: "strings" }]],
          ["clsx", [{ match: "strings" }]],
        ],
      },
    },
    rules: {
      "better-tailwindcss/no-conflicting-classes": "error",
      "better-tailwindcss/no-deprecated-classes": "error",
      "better-tailwindcss/no-duplicate-classes": "error",
      "better-tailwindcss/no-unknown-classes": "error",
      "better-tailwindcss/enforce-canonical-classes": "error",
      "better-tailwindcss/no-unnecessary-whitespace": "error",
      "better-tailwindcss/enforce-consistent-class-order": "warn",
      "better-tailwindcss/no-restricted-classes": [
        "error",
        {
          restrict: [
            {
              pattern: `^(?:[a-z0-9-]+:)*(?:bg|text|border|ring|fill|stroke|decoration|outline|accent|caret)-(?:${RAW_PALETTE_COLORS})(?:-\\d+|/[0-9]+)?$`,
              message:
                "Use Autumn semantic design tokens (e.g. bg-surface-container-low, text-on-surface, border-outline-variant) instead of raw palette colors.",
            },
            {
              pattern:
                "^(?:[a-z0-9-]+:)*(?:bg|text|border|ring|fill|stroke|decoration|outline|accent|caret)-\\[#[0-9a-fA-F]+\\]$",
              message:
                "Avoid arbitrary hex color classes in JSX. Define semantic tokens in src/index.css instead.",
            },
          ],
        },
      ],
    },
  }
)
