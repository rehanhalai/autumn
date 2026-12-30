import { AlertCircle, ArrowLeft, ChevronDown, ChevronUp, RotateCcw } from "lucide-react"
import { useState } from "react"

import { MarkdownView } from "@/modules/summary/components/MarkdownView"
import type { QaMessage } from "@/modules/qa/types"
import { Alert, AlertDescription } from "@/shared/ui/alert"
import { Badge } from "@/shared/ui/badge"
import { Bubble, BubbleContent } from "@/shared/ui/bubble"
import { Button } from "@/shared/ui/button"
import { Message, MessageContent, MessageFooter, MessageGroup } from "@/shared/ui/message"
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/shared/ui/message-scroller"

interface QaChatPaneProps {
  messages: QaMessage[]
  submitError: string | null
  focusedMessageId: string | null
  isSubmitting: boolean
  onBackToSummary: () => void
  onRetry: (question: string) => void
}

function CitationChip({
  index,
  isExpanded,
  onToggle,
}: {
  index: number
  isExpanded: boolean
  onToggle: () => void
}) {
  return (
    <Button
      type="button"
      variant="secondary"
      size="xs"
      onClick={onToggle}
      aria-expanded={isExpanded}
      className="h-auto rounded-sm border border-border bg-secondary px-1.5 py-0.5 text-mono-sm font-mono text-foreground hover:bg-accent"
    >
      [{index}]
    </Button>
  )
}

function QaTurnItem({
  message,
  isSubmitting,
  onRetry,
}: {
  message: QaMessage
  isSubmitting: boolean
  onRetry: (question: string) => void
}) {
  const [expandedCitationIdx, setExpandedCitationIdx] = useState<number | null>(null)
  const [showAbstainedPassages, setShowAbstainedPassages] = useState(false)

  const expandedCitation =
    expandedCitationIdx !== null ? message.citations[expandedCitationIdx] : null

  return (
    <MessageGroup data-message-id={message.id} className="gap-3">
      <Message align="end">
        <MessageContent>
          <Bubble align="end" variant="default" className="animate-qa-bubble-in">
            <BubbleContent>{message.question}</BubbleContent>
          </Bubble>
        </MessageContent>
      </Message>

      <Message align="start">
        <MessageContent>
          {message.status === "queued" ? (
            <Badge
              variant="secondary"
              className="w-fit animate-qa-bubble-in rounded-sm bg-secondary px-2 py-0.5 text-mono-sm font-mono text-foreground"
            >
              {message.queuePosition && message.queuePosition > 0
                ? `Queued (position #${message.queuePosition})...`
                : "Queued..."}
            </Badge>
          ) : null}

          {message.status === "running" && !message.answer ? (
            <Bubble variant="muted" className="animate-qa-bubble-in">
              <BubbleContent className="flex items-center gap-2 text-muted-foreground">
                <span className="flex items-center gap-1" aria-hidden="true">
                  <span className="size-1.5 animate-pulse rounded-full bg-muted-foreground/70 animation-delay-0" />
                  <span className="size-1.5 animate-pulse rounded-full bg-muted-foreground/70 animation-delay-160" />
                  <span className="size-1.5 animate-pulse rounded-full bg-muted-foreground/70 animation-delay-320" />
                </span>
                <span className="text-mono-sm font-mono">
                  {message.liveStage || "Still generating..."}
                </span>
              </BubbleContent>
            </Bubble>
          ) : null}

          {message.status === "completed" || (message.status === "running" && message.answer) ? (
            <Bubble variant="muted" className="animate-qa-bubble-in">
              <BubbleContent className="text-foreground transition-opacity duration-200">
                <MarkdownView
                  content={message.answer
                    .replace(/<think>[\s\S]*?<\/think>/gi, "")
                    .replace(/<think>[\s\S]*$/gi, "")
                    .replace(/<\/?excerpt\b[^>]*>/gi, "")
                    .trim()}
                />
                {message.status === "running" ? (
                  <span
                    aria-hidden="true"
                    className="ml-1 inline-block h-3.5 w-1.5 animate-pulse rounded-full bg-primary/80 align-middle"
                  />
                ) : null}
              </BubbleContent>
            </Bubble>
          ) : null}

          {message.status === "abstained" ? (
            <div className="flex animate-qa-bubble-in flex-col gap-2">
              <Bubble variant="muted">
                <BubbleContent className="text-muted-foreground">
                  Not found in this document.
                </BubbleContent>
              </Bubble>
              {message.citations.length > 0 ? (
                <div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => setShowAbstainedPassages((prev) => !prev)}
                    className="h-auto px-0 text-xs text-muted-foreground hover:bg-transparent hover:text-foreground"
                  >
                    {showAbstainedPassages ? (
                      <ChevronUp className="size-3.5" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="size-3.5" aria-hidden="true" />
                    )}
                    <span>Closest searched passages ({message.citations.length})</span>
                  </Button>
                  {showAbstainedPassages ? (
                    <ul className="mt-2 flex flex-col gap-1.5">
                      {message.citations.map((c) => (
                        <li
                          key={c.chunk_id}
                          className="rounded-sm border border-border bg-background p-2 text-xs text-muted-foreground"
                        >
                          <span className="font-mono text-foreground">
                            Chunk {c.chunk_index + 1}:
                          </span>
                          <div className="mt-1">
                            <MarkdownView content={c.snippet} />
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}

          {message.status === "failed" ? (
            <Alert variant="destructive">
              <AlertCircle className="size-4" aria-hidden="true" />
              <AlertDescription className="flex flex-col gap-2">
                <span>{message.answer || "Something went wrong answering this question."}</span>
                <div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isSubmitting}
                    onClick={() => onRetry(message.question)}
                  >
                    <RotateCcw className="size-3.5" aria-hidden="true" />
                    <span>Retry</span>
                  </Button>
                </div>
              </AlertDescription>
            </Alert>
          ) : null}

          {message.status === "completed" && message.citations.length > 0 ? (
            <MessageFooter className="animate-qa-bubble-in flex-col items-start gap-2 px-0">
              <div className="flex flex-wrap items-center gap-1.5">
                {message.citations.map((citation, idx) => (
                  <CitationChip
                    key={citation.chunk_id}
                    index={idx + 1}
                    isExpanded={expandedCitationIdx === idx}
                    onToggle={() => setExpandedCitationIdx((prev) => (prev === idx ? null : idx))}
                  />
                ))}
              </div>

              {expandedCitation ? (
                <div className="w-full rounded-sm border border-border bg-background p-2.5 text-xs/relaxed text-muted-foreground">
                  <span className="mb-1 block font-mono text-foreground">
                    Source [{expandedCitationIdx! + 1}] · Chunk {expandedCitation.chunk_index + 1}
                  </span>
                  <MarkdownView content={expandedCitation.snippet} />
                </div>
              ) : null}
            </MessageFooter>
          ) : null}
        </MessageContent>
      </Message>
    </MessageGroup>
  )
}

export function QaChatPane({
  messages,
  submitError,
  isSubmitting,
  onBackToSummary,
  onRetry,
}: QaChatPaneProps) {
  return (
    <section
      aria-label="Q&A Chat"
      className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-hidden bg-muted/30 p-4 lg:p-6"
    >
      <header className="flex items-center justify-between border-b border-border pb-3">
        <span className="text-xs font-medium text-muted-foreground">Q&amp;A</span>
        <Button type="button" variant="ghost" size="sm" onClick={onBackToSummary}>
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          <span>Back to Summary</span>
        </Button>
      </header>

      <p className="text-xs text-muted-foreground">
        Each question is answered on its own from this document.
      </p>

      {submitError ? (
        <Alert variant="destructive">
          <AlertCircle className="size-4" aria-hidden="true" />
          <AlertDescription>{submitError}</AlertDescription>
        </Alert>
      ) : null}

      <MessageScrollerProvider>
        <MessageScroller className="flex-1">
          <MessageScrollerViewport className="pr-1">
            <MessageScrollerContent className="gap-6 pb-4">
              {messages.map((msg, idx) => (
                <MessageScrollerItem key={msg.id} scrollAnchor={idx === messages.length - 1}>
                  <QaTurnItem message={msg} isSubmitting={isSubmitting} onRetry={onRetry} />
                </MessageScrollerItem>
              ))}
            </MessageScrollerContent>
          </MessageScrollerViewport>
          <MessageScrollerButton />
        </MessageScroller>
      </MessageScrollerProvider>
    </section>
  )
}
