import type { SummaryItem } from "@/modules/processing/types"
import { cn } from "@/shared/lib/utils"

interface SummaryPaneProps {
  summary: SummaryItem[]
  activeSentenceId: number | null
  onSelectSource: (sentenceId: number) => void
}

export function SummaryPane({ summary, activeSentenceId, onSelectSource }: SummaryPaneProps) {
  return (
    <section
      aria-label="Summary"
      className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-xs"
    >
      <div className="flex items-center justify-between border-b pb-2">
        <h2 className="font-heading text-base font-semibold">Summary</h2>
        <span className="font-mono text-xs text-muted-foreground">
          {summary.length} {summary.length === 1 ? "point" : "points"}
        </span>
      </div>

      {summary.length === 0 ? (
        <p className="text-sm text-muted-foreground">No summary points generated.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {summary.map((item, idx) => (
            <li key={`${idx}-${item.text.slice(0, 16)}`} className="text-sm leading-relaxed">
              <span>{item.text}</span>{" "}
              <span className="inline-flex flex-wrap items-center gap-1 align-middle">
                {item.source_ids.map((sourceId) => {
                  const isActive = activeSentenceId === sourceId
                  return (
                    <button
                      key={sourceId}
                      type="button"
                      onClick={() => onSelectSource(sourceId)}
                      aria-label={`Jump to source sentence S${sourceId}`}
                      aria-pressed={isActive}
                      className={cn(
                        "inline-flex cursor-pointer items-center rounded px-1.5 py-0.5 font-mono text-xs font-medium transition-colors",
                        isActive
                          ? "bg-primary text-primary-foreground"
                          : "bg-secondary text-secondary-foreground hover:bg-primary/15 hover:text-primary"
                      )}
                    >
                      [S{sourceId}]
                    </button>
                  )
                })}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
