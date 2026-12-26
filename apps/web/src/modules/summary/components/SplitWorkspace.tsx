import { ArrowRight, ChevronDown, ChevronUp } from "lucide-react"
import { useState } from "react"

import { MarkdownView } from "@/modules/summary/components/MarkdownView"
import { SummaryPane } from "@/modules/summary/components/SummaryPane"
import type { PipelineStatus, ProgressEventItem, SourceType } from "@/modules/summary/types"
import { Badge } from "@/shared/ui/badge"
import { Button } from "@/shared/ui/button"
import { Input } from "@/shared/ui/input"
import { ScrollArea } from "@/shared/ui/scroll-area"
import { Skeleton } from "@/shared/ui/skeleton"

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
  const [resourceExpanded, setResourceExpanded] = useState(false)

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-background lg:grid lg:h-full lg:grid-cols-2 lg:overflow-hidden">
      <section
        aria-label="Resource"
        className="order-2 flex min-w-0 flex-col justify-between gap-4 border-t border-border p-4 lg:order-1 lg:min-h-0 lg:gap-6 lg:border-t-0 lg:border-r lg:p-6"
      >
        <div className="flex min-h-0 flex-1 flex-col gap-3 lg:gap-4">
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
            <div className="flex items-center gap-2">
              <span className="text-mono-sm font-mono text-muted-foreground tabular-nums">
                {wordCount} words
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-expanded={resourceExpanded}
                aria-label={resourceExpanded ? "Collapse resource" : "Expand resource"}
                className="lg:hidden"
                onClick={() => setResourceExpanded((prev) => !prev)}
              >
                {resourceExpanded ? (
                  <ChevronUp className="size-4" aria-hidden="true" />
                ) : (
                  <ChevronDown className="size-4" aria-hidden="true" />
                )}
              </Button>
            </div>
          </header>

          <div
            className={`relative transition-all duration-200 ${
              resourceExpanded ? "block" : "hidden lg:block"
            }`}
          >
            <ScrollArea className="h-[calc(100svh-10rem)] pr-3">
              <article className="w-full pb-6">
                {resourceText ? (
                  <MarkdownView content={resourceText} />
                ) : (
                  <div
                    className="flex flex-col gap-5"
                    aria-busy="true"
                    aria-label="Loading resource"
                  >
                    <div className="flex flex-col gap-2">
                      <Skeleton className="h-5 w-1/3 rounded-sm bg-secondary" />
                      <Skeleton className="h-3.5 w-full rounded-sm bg-secondary" />
                      <Skeleton className="h-3.5 w-11/12 rounded-sm bg-secondary" />
                      <Skeleton className="h-3.5 w-4/5 rounded-sm bg-secondary" />
                    </div>
                    <div className="flex flex-col gap-2 pt-2">
                      <Skeleton className="h-4 w-2/5 rounded-sm bg-secondary" />
                      <Skeleton className="h-3.5 w-full rounded-sm bg-secondary" />
                      <Skeleton className="h-3.5 w-10/12 rounded-sm bg-secondary" />
                      <Skeleton className="h-3.5 w-9/12 rounded-sm bg-secondary" />
                    </div>
                  </div>
                )}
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
