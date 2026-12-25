import { ArrowRight } from "lucide-react"

import { SummaryPane } from "@/modules/summary/components/SummaryPane"
import type { PipelineStatus, ProgressEventItem, SourceType } from "@/modules/summary/types"
import { Badge } from "@/shared/ui/badge"
import { Button } from "@/shared/ui/button"
import { Input } from "@/shared/ui/input"
import { ScrollArea } from "@/shared/ui/scroll-area"

interface SplitWorkspaceProps {
  status: PipelineStatus
  sourceType?: SourceType
  resourceText: string
  summaryText: string
  progressEvents: ProgressEventItem[]
  durationSeconds?: number | null
  tokenCount?: number | null
  errorMessage: string | null
  activeDocId: number | null
  onReset: () => void
  onViewConceptMap?: (docId: number | null) => void
  onGenerateFlashNotes?: (docId: number | null) => void
}

const SOURCE_LABELS: Record<SourceType, string> = {
  raw: "Text",
  url: "URL",
  pdf: "PDF",
}

function countWords(text: string): number {
  const trimmed = text.trim()
  if (!trimmed) {
    return 0
  }
  return trimmed.split(/\s+/).length
}

export function SplitWorkspace({
  status,
  sourceType = "raw",
  resourceText,
  summaryText,
  progressEvents,
  durationSeconds = null,
  tokenCount = null,
  errorMessage,
  activeDocId,
  onReset,
  onViewConceptMap,
  onGenerateFlashNotes,
}: SplitWorkspaceProps) {
  const wordCount = countWords(resourceText)
  const isProcessing = status === "processing"

  return (
    <div className="grid flex-1 grid-cols-1 bg-background lg:grid-cols-2">
      <section
        aria-label="Resource"
        className="flex min-w-0 flex-col justify-between gap-6 border-b border-border p-6 lg:border-r lg:border-b-0"
      >
        <div className="flex min-h-0 flex-1 flex-col gap-4">
          <header className="flex items-center justify-between border-b border-border pb-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-muted-foreground">Resource</span>
              <Badge
                variant="secondary"
                className="rounded-sm bg-secondary px-2 py-0.5 text-mono-sm font-mono text-foreground"
              >
                {SOURCE_LABELS[sourceType]}
              </Badge>
            </div>
            <span className="text-mono-sm font-mono text-muted-foreground tabular-nums">
              {wordCount} words
            </span>
          </header>

          <div className="relative">
            <ScrollArea className="h-[calc(100svh-10rem)] pr-3">
              <article className="w-full space-y-4 pb-6 text-sm/relaxed wrap-anywhere text-pretty whitespace-pre-wrap text-foreground">
                {resourceText || "Waiting for source text..."}
              </article>
            </ScrollArea>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-linear-to-t from-background to-transparent"
            />
          </div>
        </div>

        <div className="flex items-center gap-2 rounded-md border border-border bg-card p-2">
          <Input
            type="text"
            disabled
            aria-label={isProcessing ? "Summarizing source" : "Ask a follow-up question"}
            placeholder={isProcessing ? "Summarizing source..." : "Follow-up Q&A coming soon..."}
            className="h-8 flex-1 border-0 bg-transparent text-sm text-muted-foreground shadow-none placeholder:text-muted-foreground focus-visible:ring-0"
          />
          <Button
            type="button"
            size="icon-sm"
            variant="secondary"
            disabled
            aria-label="Send follow-up question"
            className="rounded-sm bg-secondary text-muted-foreground"
          >
            <ArrowRight className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </section>

      <SummaryPane
        status={status}
        summaryText={summaryText}
        progressEvents={progressEvents}
        durationSeconds={durationSeconds}
        tokenCount={tokenCount}
        errorMessage={errorMessage}
        activeDocId={activeDocId}
        onReset={onReset}
        onViewConceptMap={onViewConceptMap}
        onGenerateFlashNotes={onGenerateFlashNotes}
      />
    </div>
  )
}
