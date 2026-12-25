import { Network } from "lucide-react"

import { Button } from "@/shared/ui/button"

interface ConceptMapEmptyProps {
  onBackToSummary: () => void
}

export function ConceptMapEmpty({ onBackToSummary }: ConceptMapEmptyProps) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-12 text-center">
      <div className="flex size-10 items-center justify-center rounded-md border border-border bg-muted text-muted-foreground">
        <Network className="size-5" aria-hidden="true" />
      </div>
      <div className="flex max-w-sm flex-col gap-1.5">
        <h2 className="text-headline-md font-serif text-foreground">Too few concepts to map</h2>
        <p className="text-sm text-pretty text-muted-foreground">
          This document did not contain enough distinct keywords to build a concept map.
        </p>
      </div>
      <Button type="button" variant="outline" onClick={onBackToSummary}>
        Back to summary
      </Button>
    </div>
  )
}
