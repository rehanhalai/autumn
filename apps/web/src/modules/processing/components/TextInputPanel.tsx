import { Button } from "@/shared/ui/button"

interface TextInputPanelProps {
  text: string
  onChange: (value: string) => void
  onSubmit: () => void
  onReset: () => void
  isPending: boolean
  errorMessage: string | null
}

export function TextInputPanel({
  text,
  onChange,
  onSubmit,
  onReset,
  isPending,
  errorMessage,
}: TextInputPanelProps) {
  const trimmed = text.trim()
  const wordCount = trimmed ? trimmed.split(/\s+/).length : 0

  return (
    <section className="flex flex-col gap-3 rounded-lg border border-outline-variant bg-surface-container-lowest p-5 shadow-card">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor="source-text-input" className="text-sm font-semibold text-on-surface">
          Source Text
        </label>
        <span className="text-mono-sm text-on-surface-variant">
          {wordCount} {wordCount === 1 ? "word" : "words"}
        </span>
      </div>

      <textarea
        id="source-text-input"
        value={text}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Paste an article, chapter, or study notes..."
        rows={6}
        className="w-full resize-y rounded-sm border border-outline-variant bg-surface px-3 py-2.5 text-reading-md text-on-surface transition-colors duration-120 ease-autumn outline-none placeholder:text-outline focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20"
      />

      {errorMessage ? (
        <p role="alert" className="text-xs font-medium text-destructive">
          {errorMessage}
        </p>
      ) : null}

      <div className="flex items-center justify-end gap-2">
        {text.length > 0 ? (
          <Button type="button" variant="outline" onClick={onReset} disabled={isPending}>
            Clear
          </Button>
        ) : null}
        <Button type="button" onClick={onSubmit} disabled={isPending || !trimmed}>
          {isPending ? "Summarizing..." : "Summarize"}
        </Button>
      </div>
    </section>
  )
}
