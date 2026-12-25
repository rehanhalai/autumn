import { ArrowRight, MousePointerClick } from "lucide-react"

import type { ConceptNode } from "@/modules/concept-map/types"
import { Button } from "@/shared/ui/button"

interface ConceptDetailPanelProps {
  selectedNode: ConceptNode | null
  connectedNodes: ConceptNode[]
  onSelectNode: (nodeId: number) => void
  onClearSelection: () => void
}

export function ConceptDetailPanel({
  selectedNode,
  connectedNodes,
  onSelectNode,
  onClearSelection,
}: ConceptDetailPanelProps) {
  if (!selectedNode) {
    return (
      <aside
        aria-label="Concept details"
        className="flex flex-col items-center justify-center gap-3 border-t border-border bg-muted/30 p-6 text-center lg:col-span-4 lg:border-t-0 lg:border-l"
      >
        <div className="flex size-9 items-center justify-center rounded-md border border-border bg-card text-muted-foreground">
          <MousePointerClick className="size-4" aria-hidden="true" />
        </div>
        <p className="max-w-[240px] text-sm text-pretty text-muted-foreground">
          Click any concept bubble on the map to inspect its connections and source sentences.
        </p>
      </aside>
    )
  }

  const wikipediaUrl = `https://en.wikipedia.org/wiki/Special:Search?search=${encodeURIComponent(
    selectedNode.label
  )}`

  return (
    <aside
      aria-label="Concept details"
      className="flex flex-col justify-between gap-6 border-t border-border bg-muted/30 p-6 lg:col-span-4 lg:border-t-0 lg:border-l"
    >
      <div
        key={selectedNode.id}
        className="flex animate-in flex-col gap-6 duration-180 ease-out fade-in motion-reduce:animate-none"
      >
        <div className="flex flex-col gap-2 border-b border-border pb-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-mono-sm font-mono text-muted-foreground">
              {selectedNode.is_center ? "Main topic" : "Connected concept"}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onClearSelection}
              className="h-auto px-2 py-1 text-xs text-muted-foreground hover:text-foreground"
            >
              Clear
            </Button>
          </div>
          <h2 className="text-headline-md font-serif text-balance text-foreground">
            {selectedNode.label}
          </h2>
        </div>

        <div className="flex flex-col gap-2.5">
          <h3 className="text-xs font-medium text-muted-foreground">Connected concepts</h3>
          {connectedNodes.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {connectedNodes.map((neighbor) => (
                <Button
                  key={neighbor.id}
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onSelectNode(neighbor.id)}
                  className="h-auto rounded-full border-border bg-card px-3 py-1 text-xs font-medium text-foreground transition-colors duration-180 hover:border-primary/60 hover:bg-accent motion-reduce:transition-none"
                >
                  {neighbor.label}
                </Button>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              No direct same-sentence connections in this document.
            </p>
          )}
        </div>

        <div className="flex flex-col gap-2.5">
          <h3 className="text-xs font-medium text-muted-foreground">In this text</h3>
          {selectedNode.sentences.length > 0 ? (
            <ul className="flex flex-col gap-2.5">
              {selectedNode.sentences.map((sentence) => (
                <li
                  key={sentence.id}
                  className="rounded-md border border-border bg-card p-3 text-sm/relaxed text-pretty text-foreground"
                >
                  {sentence.text}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-muted-foreground">
              No matching source sentences saved for this concept.
            </p>
          )}
        </div>
      </div>

      <footer className="border-t border-border pt-4">
        <a
          href={wikipediaUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex w-full items-center justify-between rounded-md border border-border bg-card px-4 py-2.5 text-sm font-medium text-foreground transition-colors duration-180 hover:bg-accent motion-reduce:transition-none"
        >
          <span>Read more on Wikipedia</span>
          <ArrowRight className="size-4" aria-hidden="true" />
        </a>
      </footer>
    </aside>
  )
}
