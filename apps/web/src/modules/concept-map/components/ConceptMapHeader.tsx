import { ArrowLeft } from "lucide-react"

import { Button } from "@/shared/ui/button"

interface ConceptMapHeaderProps {
  title: string
  nodeCount?: number
  onBackToSummary: () => void
}

export function ConceptMapHeader({ title, nodeCount, onBackToSummary }: ConceptMapHeaderProps) {
  return (
    <header className="flex items-center justify-between border-b border-border pb-4">
      <div className="flex min-w-0 items-center gap-3">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onBackToSummary}
          className="gap-1.5 px-2 text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span>Back to summary</span>
        </Button>
        <span className="h-4 w-px bg-border" aria-hidden="true" />
        <h1 className="truncate text-sm font-medium text-foreground">{title}</h1>
      </div>

      {typeof nodeCount === "number" && nodeCount > 0 ? (
        <span className="shrink-0 text-mono-sm font-mono text-muted-foreground tabular-nums">
          {nodeCount} concepts
        </span>
      ) : null}
    </header>
  )
}
