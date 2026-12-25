import { AlertCircle, Check, Layers, Network, RotateCcw } from "lucide-react"
import type { ReactNode } from "react"

import type { PipelineStatus, ProgressEventItem } from "@/modules/summary/types"
import { Alert, AlertDescription, AlertTitle } from "@/shared/ui/alert"
import { Badge } from "@/shared/ui/badge"
import { Button } from "@/shared/ui/button"
import { Card, CardContent } from "@/shared/ui/card"
import { ScrollArea } from "@/shared/ui/scroll-area"
import { Skeleton } from "@/shared/ui/skeleton"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/shared/ui/tooltip"

interface SummaryPaneProps {
  status: PipelineStatus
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

function renderInlineFormatting(text: string): ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|\[[A-Za-z]?\d+\])/g)
  return tokens.map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={index}>{part.slice(2, -2)}</strong>
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return <em key={index}>{part.slice(1, -1)}</em>
    }
    if (/^\[[A-Za-z]?\d+\]$/.test(part)) {
      return (
        <span key={index} className="text-mono-sm font-mono text-muted-foreground">
          {part}
        </span>
      )
    }
    return part
  })
}

function SummaryContent({ text }: { text: string }) {
  const lines = text.split("\n")
  const blocks: ReactNode[] = []
  let bulletBuffer: string[] = []

  const flushBullets = (keyPrefix: string) => {
    if (bulletBuffer.length === 0) {
      return
    }
    blocks.push(
      <ul key={keyPrefix} className="flex flex-col gap-3 text-sm/relaxed text-foreground">
        {bulletBuffer.map((item, idx) => (
          <li key={`${keyPrefix}-${idx}`} className="flex items-start gap-2">
            <span className="mt-0.5 text-mono-sm font-mono text-muted-foreground">•</span>
            <span className="text-pretty">{renderInlineFormatting(item)}</span>
          </li>
        ))}
      </ul>
    )
    bulletBuffer = []
  }

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim()
    if (!line) {
      flushBullets(`bullets-${index}`)
      return
    }

    if (/^[-*•]\s+/.test(line)) {
      bulletBuffer.push(line.replace(/^[-*•]\s+/, ""))
      return
    }

    flushBullets(`bullets-${index}`)

    if (line.startsWith("### ")) {
      blocks.push(
        <h3 key={`h3-${index}`} className="text-sm font-semibold text-foreground">
          {renderInlineFormatting(line.slice(4))}
        </h3>
      )
    } else if (line.startsWith("## ")) {
      blocks.push(
        <h2 key={`h2-${index}`} className="text-base font-semibold text-foreground">
          {renderInlineFormatting(line.slice(3))}
        </h2>
      )
    } else if (line.startsWith("# ")) {
      blocks.push(
        <h1 key={`h1-${index}`} className="text-headline-md font-serif text-foreground">
          {renderInlineFormatting(line.slice(2))}
        </h1>
      )
    } else {
      blocks.push(
        <p key={`p-${index}`} className="text-sm/relaxed text-pretty text-foreground">
          {renderInlineFormatting(line)}
        </p>
      )
    }
  })

  flushBullets("bullets-end")

  return <div className="flex max-w-prose flex-col gap-4">{blocks}</div>
}

export function SummaryPane({
  status,
  summaryText,
  progressEvents,
  durationSeconds = null,
  tokenCount = null,
  errorMessage,
  activeDocId,
  onReset,
  onViewConceptMap,
  onGenerateFlashNotes,
}: SummaryPaneProps) {
  const latestPercent = progressEvents[progressEvents.length - 1]?.percent ?? 15
  const metricParts: string[] = []
  if (durationSeconds !== null) {
    metricParts.push(`${durationSeconds}s`)
  }
  if (tokenCount !== null) {
    metricParts.push(`${tokenCount} tokens`)
  }

  return (
    <section
      aria-label="Summary"
      className="flex min-w-0 flex-col justify-between gap-6 bg-muted/30 p-6"
    >
      <div className="flex min-h-0 flex-1 flex-col gap-5">
        <header className="flex items-center justify-between border-b border-border pb-3">
          <span className="text-xs font-medium text-muted-foreground">Summary</span>

          {status === "processing" ? (
            <Badge
              variant="secondary"
              className="gap-2 rounded-sm bg-secondary px-2 py-0.5 text-mono-sm font-mono text-foreground"
            >
              <span className="size-1.5 animate-pulse rounded-full bg-primary" aria-hidden="true" />
              <span>Generating</span>
            </Badge>
          ) : status === "done" ? (
            <Badge
              variant="secondary"
              className="gap-1 rounded-sm bg-secondary px-2 py-0.5 text-mono-sm font-mono text-foreground"
            >
              <Check className="size-3.5" aria-hidden="true" />
              <span>Done</span>
            </Badge>
          ) : status === "error" ? (
            <Badge variant="destructive" className="rounded-sm text-mono-sm font-mono">
              Error
            </Badge>
          ) : null}
        </header>

        {status === "processing" ? (
          <div className="flex flex-col gap-5" aria-busy="true" aria-label="Loading summary">
            <div className="flex flex-col gap-2">
              <Skeleton className="h-5 w-2/5 rounded-sm bg-secondary" />
              <Skeleton className="h-3.5 w-full rounded-sm bg-secondary" />
              <Skeleton className="h-3.5 w-11/12 rounded-sm bg-secondary" />
              <Skeleton className="h-3.5 w-4/5 rounded-sm bg-secondary" />
            </div>

            <div className="flex flex-col gap-2 pt-2">
              <Skeleton className="h-4 w-1/3 rounded-sm bg-secondary" />
              <Skeleton className="h-3.5 w-full rounded-sm bg-secondary" />
              <Skeleton className="h-3.5 w-10/12 rounded-sm bg-secondary" />
              <Skeleton className="h-3.5 w-9/12 rounded-sm bg-secondary" />
            </div>

            <div className="flex flex-col gap-2 pt-2">
              <Skeleton className="h-3.5 w-full rounded-sm bg-secondary" />
              <Skeleton className="h-3.5 w-3/4 rounded-sm bg-secondary" />
            </div>
          </div>
        ) : null}

        {status === "error" ? (
          <Alert variant="destructive">
            <AlertCircle className="size-4" aria-hidden="true" />
            <AlertTitle>Unable to summarize</AlertTitle>
            <AlertDescription className="mt-1 flex min-w-0 flex-col gap-3">
              <p className="wrap-anywhere">{errorMessage || "An unexpected error occurred."}</p>
              <div>
                <Button type="button" variant="outline" size="sm" onClick={onReset}>
                  <RotateCcw className="size-3.5" aria-hidden="true" />
                  <span>Try again</span>
                </Button>
              </div>
            </AlertDescription>
          </Alert>
        ) : null}

        {status === "done" ? (
          <ScrollArea className="max-h-[calc(100svh-18rem)] pr-3">
            {summaryText ? (
              <SummaryContent text={summaryText} />
            ) : (
              <p className="text-sm text-muted-foreground">No summary content returned.</p>
            )}
          </ScrollArea>
        ) : null}
      </div>

      {status === "processing" ? (
        <Card className="border-border bg-card shadow-none">
          <CardContent className="flex flex-col gap-3 p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="size-2 animate-pulse rounded-full bg-primary" aria-hidden="true" />
                <span className="text-mono-sm font-mono font-medium text-foreground">
                  Live SSE Progress
                </span>
              </div>
              <span className="text-mono-sm font-mono text-muted-foreground tabular-nums">
                {latestPercent}%
              </span>
            </div>

            <ul className="flex flex-col gap-1 text-mono-sm font-mono">
              {progressEvents.map((event, idx) => {
                const isLatest = idx === progressEvents.length - 1
                return (
                  <li
                    key={event.id}
                    className={`tabular-nums ${
                      isLatest ? "text-foreground" : "text-muted-foreground"
                    }`}
                  >
                    {event.timestamp} · {event.message}
                  </li>
                )
              })}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      {status === "done" ? (
        <footer className="flex flex-col gap-3 border-t border-border pt-4">
          <div className="flex items-center justify-between text-mono-sm font-mono text-muted-foreground">
            <span>Summarization done</span>
            {metricParts.length > 0 ? (
              <span className="tabular-nums">{metricParts.join(" · ")}</span>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            <Button
              type="button"
              disabled={!onViewConceptMap}
              onClick={() => onViewConceptMap?.(activeDocId)}
              className="w-full gap-2 bg-primary text-primary-foreground hover:bg-primary/90"
            >
              <Network className="size-4" aria-hidden="true" />
              <span>View concept map</span>
            </Button>

            <Tooltip>
              <TooltipTrigger
                render={
                  <span className="w-full">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={!onGenerateFlashNotes}
                      onClick={() => onGenerateFlashNotes?.(activeDocId)}
                      className="w-full gap-2 border-border bg-secondary text-foreground hover:bg-accent"
                    >
                      <Layers className="size-4" aria-hidden="true" />
                      <span>Auto generate flash notes for important points</span>
                    </Button>
                  </span>
                }
              />
              {!onGenerateFlashNotes ? <TooltipContent>Coming in Feature 2</TooltipContent> : null}
            </Tooltip>
          </div>
        </footer>
      ) : null}
    </section>
  )
}
