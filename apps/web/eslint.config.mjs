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
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "cn",
              message: "Import `cn` from `@/shared/lib/utils` instead of the `cn` package.",
            },
          ],
        },
      ],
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
                "Use shadcn/Autumn semantic design tokens (e.g. bg-background, bg-card, text-foreground, text-muted-foreground, border-border) instead of raw palette colors.",
            },
            {
              pattern:
                "^(?:[a-z0-9-]+:)*(?:bg|text|border|ring|fill|stroke|decoration|outline|accent|caret)-\\[#[0-9a-fA-F]+\\]$",
              message:
                "Avoid arbitrary hex color classes in JSX. Define semantic tokens in src/index.css instead.",
            },
            {
              pattern:
                "^(?:[a-z0-9-]+:)*(?:bg|text|border|ring|fill|stroke|decoration|outline|accent|caret)-(?:surface(?:-container(?:-(?:lowest|low|high|highest))?)?|on-surface(?:-variant)?|outline(?:-variant)?)(?:/[0-9]+)?$",
              message:
                "Use shadcn/ui semantic tokens (bg-background, bg-card, bg-muted, text-foreground, text-muted-foreground, border-border) instead of legacy surface/outline tokens so shadcn presets apply cleanly.",
            },
          ],
        },
      ],
    },
  },
  {
    files: [
      "src/app/**/*.{ts,tsx}",
      "src/modules/**/*.{ts,tsx}",
      "src/shared/components/**/*.{ts,tsx}",
    ],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "JSXOpeningElement[name.name='button']",
          message:
            "Use the shadcn/ui <Button> primitive from `@/shared/ui/button` instead of raw <button>.",
        },
        {
          selector:
            "JSXOpeningElement[name.name='input']:not(:has(JSXAttribute[name.name='type'][value.value='file']))",
          message:
            "Use the shadcn/ui <Input> primitive from `@/shared/ui/input` instead of raw <input>.",
        },
        {
          selector: "JSXOpeningElement[name.name='textarea']",
          message:
            "Use the shadcn/ui <Textarea> primitive from `@/shared/ui/textarea` instead of raw <textarea>.",
        },
        {
          selector:
            "JSXAttribute[name.name='style'] ObjectExpression > Property[key.name=/^(color|backgroundColor|background|borderColor|fontFamily)$/]",
          message:
            "Do not use inline style overrides for colors or fonts; use shadcn/Autumn Tailwind tokens instead.",
        },
      ],
    },
  }
)
