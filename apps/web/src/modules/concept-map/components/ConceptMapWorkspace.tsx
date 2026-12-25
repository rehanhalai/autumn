import { AlertCircle } from "lucide-react"

import { ConceptDetailPanel } from "@/modules/concept-map/components/ConceptDetailPanel"
import { ConceptMapCanvas } from "@/modules/concept-map/components/ConceptMapCanvas"
import { ConceptMapEmpty } from "@/modules/concept-map/components/ConceptMapEmpty"
import { ConceptMapHeader } from "@/modules/concept-map/components/ConceptMapHeader"
import { useConceptMap } from "@/modules/concept-map/hooks/useConceptMap"
import { Alert, AlertDescription, AlertTitle } from "@/shared/ui/alert"
import { Button } from "@/shared/ui/button"
import { Skeleton } from "@/shared/ui/skeleton"

interface ConceptMapWorkspaceProps {
  docId: number
  documentTitle?: string
  onBackToSummary: () => void
}

export function ConceptMapWorkspace({
  docId,
  documentTitle = "Concept Map",
  onBackToSummary,
}: ConceptMapWorkspaceProps) {
  const map = useConceptMap(docId)

  return (
    <div className="grid flex-1 animate-in grid-cols-1 bg-background duration-220 ease-out fade-in slide-in-from-bottom-2 motion-reduce:animate-none lg:grid-cols-12">
      <section
        aria-label="Concept map workspace"
        className="flex min-w-0 flex-col gap-5 p-6 lg:col-span-8"
      >
        <ConceptMapHeader
          title={documentTitle}
          nodeCount={map.status === "ready" ? map.nodes.length : undefined}
          onBackToSummary={onBackToSummary}
        />

        {map.status === "loading" ? (
          <div className="flex flex-1 flex-col gap-4" aria-busy="true" aria-label="Loading map">
            <Skeleton className="min-h-[460px] flex-1 rounded-lg" />
          </div>
        ) : null}

        {map.status === "error" ? (
          <div className="flex flex-1 items-center justify-center">
            <Alert variant="destructive" className="max-w-md">
              <AlertCircle className="size-4" aria-hidden="true" />
              <AlertTitle>Unable to load concept map</AlertTitle>
              <AlertDescription className="mt-2 flex flex-col gap-3">
                <p>{map.errorMessage || "An unexpected error occurred."}</p>
                <div className="flex gap-2">
                  <Button type="button" size="sm" onClick={map.reload}>
                    Retry
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={onBackToSummary}>
                    Back to summary
                  </Button>
                </div>
              </AlertDescription>
            </Alert>
          </div>
        ) : null}

        {map.status === "empty" ? <ConceptMapEmpty onBackToSummary={onBackToSummary} /> : null}

        {map.status === "ready" ? (
          <ConceptMapCanvas
            nodes={map.nodes}
            edges={map.edges}
            selectedNodeId={map.selectedNodeId}
            neighborIdSet={map.neighborIdSet}
            onSelectNode={map.selectNode}
          />
        ) : null}
      </section>

      {map.status === "loading" ? (
        <aside className="flex flex-col gap-4 border-t border-border bg-muted/30 p-6 lg:col-span-4 lg:border-t-0 lg:border-l">
          <Skeleton className="h-5 w-1/3" />
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-24 w-full" />
        </aside>
      ) : map.status === "ready" ? (
        <ConceptDetailPanel
          selectedNode={map.selectedNode}
          connectedNodes={map.connectedNodes}
          onSelectNode={map.selectNode}
          onClearSelection={map.clearSelection}
        />
      ) : null}
    </div>
  )
}
