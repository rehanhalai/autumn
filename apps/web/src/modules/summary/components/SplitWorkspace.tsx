import { ArrowRight, ChevronDown, ChevronUp } from "lucide-react"
import { useState, type FormEvent } from "react"

import { QaChatPane, useDocumentQa } from "@/modules/qa"
import { MarkdownView } from "@/modules/summary/components/MarkdownView"
import { SummaryPane } from "@/modules/summary/components/SummaryPane"
import type { PipelineStatus, ProgressEventItem, SourceType } from "@/modules/summary/types"
import { Badge } from "@/shared/ui/badge"
import { Button } from "@/shared/ui/button"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/shared/ui/input-group"
import { ScrollArea } from "@/shared/ui/scroll-area"
import { Skeleton } from "@/shared/ui/skeleton"
import { Tabs, TabsList, TabsTrigger } from "@/shared/ui/tabs"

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
  const [questionInput, setQuestionInput] = useState("")
  const qa = useDocumentQa(activeDocId)

  const handleQuestionSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmed = questionInput.trim()
    if (!trimmed || qa.isSubmitting || activeDocId === null) {
      return
    }
    setQuestionInput("")
    void qa.submitQuestion(trimmed)
  }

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

        <form onSubmit={handleQuestionSubmit}>
          <InputGroup className="h-11 rounded-md border-border bg-card">
            <InputGroupInput
              type="text"
              value={questionInput}
              onChange={(event) => setQuestionInput(event.target.value)}
              maxLength={500}
              disabled={isProcessing || qa.isSubmitting || activeDocId === null}
              aria-label={isProcessing ? "Summarizing source" : "Ask about this reading"}
              placeholder={isProcessing ? "Summarizing source..." : "Ask about this reading..."}
            />
            <InputGroupAddon align="inline-end">
              <InputGroupButton
                type="submit"
                size="icon-sm"
                variant="secondary"
                disabled={
                  isProcessing || qa.isSubmitting || activeDocId === null || !questionInput.trim()
                }
                aria-label="Send question"
                className="rounded-sm"
              >
                <ArrowRight className="size-4" aria-hidden="true" />
              </InputGroupButton>
            </InputGroupAddon>
          </InputGroup>
        </form>
      </section>

      <div className="order-1 flex min-h-0 flex-1 flex-col overflow-hidden lg:order-2">
        {qa.messages.length > 0 || qa.isChatView ? (
          <div className="flex items-center border-b border-border bg-muted/30 px-4 pt-3 pb-2 lg:px-6">
            <Tabs
              value={qa.isChatView ? "qa" : "summary"}
              onValueChange={(value) => qa.setIsChatView(value === "qa")}
            >
              <TabsList variant="line">
                <TabsTrigger value="summary">Summary</TabsTrigger>
                <TabsTrigger value="qa">Q&amp;A ({qa.messages.length})</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        ) : null}

        {qa.isChatView ? (
          <QaChatPane
            messages={qa.messages}
            submitError={qa.submitError}
            focusedMessageId={qa.focusedMessageId}
            isSubmitting={qa.isSubmitting}
            onBackToSummary={() => qa.setIsChatView(false)}
            onRetry={(question) => {
              void qa.submitQuestion(question)
            }}
          />
        ) : (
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
        )}
      </div>
    </div>
  )
}
