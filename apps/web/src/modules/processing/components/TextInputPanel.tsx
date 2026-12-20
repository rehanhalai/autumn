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
    <section className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-xs">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor="source-text-input" className="text-sm font-medium">
          Source Text
        </label>
        <span className="font-mono text-xs text-muted-foreground">
          {wordCount} {wordCount === 1 ? "word" : "words"}
        </span>
      </div>

      <textarea
        id="source-text-input"
        value={text}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Paste an article, chapter, or study notes..."
        rows={6}
        className="w-full resize-y rounded-lg border border-input bg-background px-3 py-2 text-sm leading-relaxed outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
      />

      {errorMessage ? (
        <p role="alert" className="text-xs text-destructive">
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
