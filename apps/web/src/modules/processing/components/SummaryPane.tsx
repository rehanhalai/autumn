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
      className="flex flex-col gap-4 rounded-lg border border-outline-variant bg-surface-container-low p-6 shadow-card"
    >
      <div className="flex items-center justify-between border-b border-outline-variant pb-3">
        <h2 className="text-headline-md text-on-surface">Summary</h2>
        <span className="text-mono-sm text-on-surface-variant">
          {summary.length} {summary.length === 1 ? "point" : "points"}
        </span>
      </div>

      {summary.length === 0 ? (
        <p className="text-sm text-on-surface-variant">No summary points generated.</p>
      ) : (
        <ul className="flex flex-col gap-3.5">
          {summary.map((item, idx) => (
            <li
              key={`${idx}-${item.text.slice(0, 16)}`}
              className="text-sm/relaxed text-on-surface"
            >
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
                        "inline-flex cursor-pointer items-center rounded-sm px-1.5 py-0.5 text-mono-sm transition-colors duration-120 ease-autumn",
                        isActive
                          ? "bg-primary text-primary-foreground"
                          : "bg-primary-container text-on-primary-container hover:bg-primary hover:text-primary-foreground"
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
