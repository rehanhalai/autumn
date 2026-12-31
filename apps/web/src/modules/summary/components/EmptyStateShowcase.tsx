import { BookOpenText, FileText, MessageSquareText, Network, Sparkles } from "lucide-react"

import { Badge } from "@/shared/ui/badge"
import { Card, CardContent } from "@/shared/ui/card"

export function EmptyStateShowcase() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center gap-6 py-4">
      <div className="flex max-w-lg flex-col items-center gap-2.5 text-center">
        <div className="flex size-10 items-center justify-center rounded-md border border-border bg-muted text-primary">
          <BookOpenText className="size-5" aria-hidden="true" />
        </div>
        <h1 className="text-headline-lg text-balance text-foreground">
          What would you like to summarize?
        </h1>
        <p className="text-sm text-pretty text-muted-foreground">
          Drop a PDF, paste a URL, or type raw text below. Autumn turns any source into structured
          study tools.
        </p>
      </div>

      <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
        <Card className="border-border bg-card shadow-none">
          <CardContent className="flex flex-col gap-3 p-4">
            <div className="flex items-center gap-2">
              <div className="flex size-7 items-center justify-center rounded-sm bg-secondary text-primary">
                <FileText className="size-4" aria-hidden="true" />
              </div>
              <h2 className="text-sm font-medium text-foreground">Structured Summary</h2>
            </div>
            <p className="text-xs text-muted-foreground">
              Clean headings, key points, and reading time estimates from long PDFs or articles.
            </p>
            <div
              aria-hidden="true"
              className="flex flex-col gap-1.5 rounded-sm border border-border bg-background p-2.5"
            >
              <div className="h-2 w-2/5 rounded-xs bg-primary/40" />
              <div className="h-1.5 w-full rounded-xs bg-muted" />
              <div className="h-1.5 w-4/5 rounded-xs bg-muted" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-border bg-card shadow-none">
          <CardContent className="flex flex-col gap-3 p-4">
            <div className="flex items-center gap-2">
              <div className="flex size-7 items-center justify-center rounded-sm bg-secondary text-primary">
                <MessageSquareText className="size-4" aria-hidden="true" />
              </div>
              <h2 className="text-sm font-medium text-foreground">Source-Grounded Q&amp;A</h2>
            </div>
            <p className="text-xs text-muted-foreground">
              Ask follow-up questions and get answers anchored directly to your reading.
            </p>
            <div
              aria-hidden="true"
              className="flex flex-col gap-1.5 rounded-sm border border-border bg-background p-2.5"
            >
              <div className="ml-auto h-2 w-3/5 rounded-xs bg-secondary" />
              <div className="flex items-center gap-1.5">
                <div className="h-1.5 w-2/5 rounded-xs bg-muted" />
                <Badge variant="outline" className="px-1.5 py-0 font-mono text-[10px]">
                  cite
                </Badge>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-border bg-card shadow-none">
          <CardContent className="flex flex-col gap-3 p-4">
            <div className="flex items-center gap-2">
              <div className="flex size-7 items-center justify-center rounded-sm bg-secondary text-primary">
                <Network className="size-4" aria-hidden="true" />
              </div>
              <h2 className="text-sm font-medium text-foreground">Concept Map</h2>
            </div>
            <p className="text-xs text-muted-foreground">
              See how main ideas connect visually across sections and topics.
            </p>
            <div
              aria-hidden="true"
              className="flex items-center justify-center gap-2 rounded-sm border border-border bg-background p-2.5"
            >
              <span className="h-2 w-10 rounded-xs bg-primary/40" />
              <span className="h-px w-4 bg-border" />
              <span className="h-2 w-12 rounded-xs bg-muted" />
              <span className="h-px w-4 bg-border" />
              <span className="h-2 w-8 rounded-xs bg-muted" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-border bg-card shadow-none">
          <CardContent className="flex flex-col gap-3 p-4">
            <div className="flex items-center gap-2">
              <div className="flex size-7 items-center justify-center rounded-sm bg-secondary text-primary">
                <Sparkles className="size-4" aria-hidden="true" />
              </div>
              <h2 className="text-sm font-medium text-foreground">Flash Notes &amp; Quiz</h2>
            </div>
            <p className="text-xs text-muted-foreground">
              Generate quick recall prompts to test what you actually remember.
            </p>
            <div
              aria-hidden="true"
              className="flex items-center justify-between gap-2 rounded-sm border border-border bg-background p-2.5"
            >
              <div className="flex flex-1 flex-col gap-1">
                <div className="h-1.5 w-3/4 rounded-xs bg-muted" />
                <div className="h-1.5 w-1/2 rounded-xs bg-muted" />
              </div>
              <Badge variant="secondary" className="px-1.5 py-0 font-mono text-[10px]">
                Q&amp;A
              </Badge>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
