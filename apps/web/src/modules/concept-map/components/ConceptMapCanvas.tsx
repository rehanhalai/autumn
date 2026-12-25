import { useMemo } from "react"

import type { ConceptEdge, ConceptNode } from "@/modules/concept-map/types"
import { cn } from "@/shared/lib/utils"
import { Button } from "@/shared/ui/button"

interface ConceptMapCanvasProps {
  nodes: ConceptNode[]
  edges: ConceptEdge[]
  selectedNodeId: number | null
  neighborIdSet: Set<number>
  onSelectNode: (nodeId: number) => void
}

interface PositionedNode {
  node: ConceptNode
  x: number
  y: number
}

function computeRadialPositions(nodes: ConceptNode[]): PositionedNode[] {
  const centerNode = nodes.find((node) => node.is_center) ?? nodes[0]
  if (!centerNode) {
    return []
  }

  const outerNodes = nodes.filter((node) => node.id !== centerNode.id)
  const positioned: PositionedNode[] = [{ node: centerNode, x: 50, y: 50 }]
  const count = outerNodes.length
  if (count === 0) {
    return positioned
  }

  const stagger = count >= 9
  outerNodes.forEach((node, index) => {
    const angle = -Math.PI / 2 + (index * 2 * Math.PI) / count
    const radiusX = stagger ? (index % 2 === 0 ? 33 : 40) : 36
    const radiusY = stagger ? (index % 2 === 0 ? 33 : 41) : 36
    const x = 50 + radiusX * Math.cos(angle)
    const y = 50 + radiusY * Math.sin(angle)
    positioned.push({
      node,
      x: Math.round(x * 100) / 100,
      y: Math.round(y * 100) / 100,
    })
  })

  return positioned
}

export function ConceptMapCanvas({
  nodes,
  edges,
  selectedNodeId,
  neighborIdSet,
  onSelectNode,
}: ConceptMapCanvasProps) {
  const positioned = useMemo(() => computeRadialPositions(nodes), [nodes])
  const positionById = useMemo(() => {
    const map = new Map<number, PositionedNode>()
    for (const item of positioned) {
      map.set(item.node.id, item)
    }
    return map
  }, [positioned])

  const hasSelection = selectedNodeId !== null

  return (
    <section
      className="relative min-h-[460px] flex-1 overflow-hidden rounded-lg border border-border bg-muted/20"
      aria-label="Interactive concept map"
    >
      <svg
        className="pointer-events-none absolute inset-0 size-full"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {edges.map((edge) => {
          const source = positionById.get(edge.source_id)
          const target = positionById.get(edge.target_id)
          if (!source || !target) {
            return null
          }
          const isConnected =
            hasSelection && (edge.source_id === selectedNodeId || edge.target_id === selectedNodeId)

          return (
            <line
              key={`${edge.source_id}-${edge.target_id}`}
              x1={source.x}
              y1={source.y}
              x2={target.x}
              y2={target.y}
              stroke="currentColor"
              strokeWidth={isConnected ? 0.5 : 0.25}
              className={cn(
                "transition-all duration-180 ease-out motion-reduce:transition-none",
                isConnected
                  ? "text-primary opacity-80"
                  : hasSelection
                    ? "text-muted-foreground opacity-15"
                    : "text-muted-foreground opacity-35"
              )}
            />
          )
        })}
      </svg>

      {positioned.map(({ node, x, y }) => {
        const isSelected = node.id === selectedNodeId
        const isNeighbor = neighborIdSet.has(node.id)
        const isDimmed = hasSelection && !isSelected && !isNeighbor

        return (
          <Button
            key={node.id}
            type="button"
            variant={node.is_center ? "default" : "outline"}
            onClick={() => onSelectNode(node.id)}
            aria-pressed={isSelected}
            style={{ left: `${x}%`, top: `${y}%` }}
            className={cn(
              "absolute h-auto -translate-1/2 rounded-full border px-3.5 py-2 text-center leading-snug whitespace-normal shadow-xs transition-all duration-180 ease-out focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none motion-reduce:transition-none",
              node.is_center
                ? "max-w-[168px] border-primary bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground dark:hover:bg-primary/90 dark:hover:text-primary-foreground"
                : "max-w-[144px] border-border bg-card text-xs font-medium text-foreground hover:border-primary/60 hover:bg-accent hover:text-foreground dark:bg-card dark:hover:bg-accent dark:hover:text-foreground",
              isSelected && "z-20 scale-105 ring-2 ring-primary/40",
              !isSelected && isNeighbor && "z-10 border-primary/50",
              !isSelected && isNeighbor && !node.is_center && "bg-accent",
              isDimmed && "opacity-40"
            )}
          >
            <span className="text-balance">{node.label}</span>
          </Button>
        )
      })}
    </section>
  )
}
