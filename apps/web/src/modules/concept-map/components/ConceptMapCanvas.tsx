import { Maximize2, Minus, Plus, Search, X } from "lucide-react"
import {
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent,
} from "react"

import type { ConceptEdge, ConceptNode } from "@/modules/concept-map/types"
import { cn } from "@/shared/lib/utils"
import { Button } from "@/shared/ui/button"
import { Input } from "@/shared/ui/input"

type MapLayout = "radial" | "tree"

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

const MIN_ZOOM = 0.5
const MAX_ZOOM = 2.2
const ZOOM_STEP = 0.2

function clampZoom(value: number): number {
  return Math.round(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value)) * 100) / 100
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
    const radiusX = stagger ? (index % 2 === 0 ? 35 : 42) : 38
    const radiusY = stagger ? (index % 2 === 0 ? 33 : 42) : 37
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

function computeTreePositions(nodes: ConceptNode[], edges: ConceptEdge[]): PositionedNode[] {
  const centerNode = nodes.find((node) => node.is_center) ?? nodes[0]
  if (!centerNode) {
    return []
  }

  const adjacency = new Map<number, number[]>()
  for (const node of nodes) {
    adjacency.set(node.id, [])
  }
  for (const edge of edges) {
    adjacency.get(edge.source_id)?.push(edge.target_id)
    adjacency.get(edge.target_id)?.push(edge.source_id)
  }

  const levels: ConceptNode[][] = []
  const nodeById = new Map(nodes.map((node) => [node.id, node]))
  const visited = new Set<number>([centerNode.id])
  let frontier: number[] = [centerNode.id]

  while (frontier.length > 0) {
    const currentLevel: ConceptNode[] = []
    const nextFrontier: number[] = []
    for (const id of frontier) {
      const item = nodeById.get(id)
      if (item) {
        currentLevel.push(item)
      }
      for (const neighbor of adjacency.get(id) ?? []) {
        if (!visited.has(neighbor)) {
          visited.add(neighbor)
          nextFrontier.push(neighbor)
        }
      }
    }
    if (currentLevel.length > 0) {
      levels.push(currentLevel)
    }
    frontier = nextFrontier
  }

  const unvisited = nodes.filter((node) => !visited.has(node.id))
  if (unvisited.length > 0) {
    levels.push(unvisited)
  }

  const expandedLevels: ConceptNode[][] = []
  const MAX_PER_ROW = 3
  for (const level of levels) {
    if (level.length <= MAX_PER_ROW) {
      expandedLevels.push(level)
    } else {
      for (let i = 0; i < level.length; i += MAX_PER_ROW) {
        expandedLevels.push(level.slice(i, i + MAX_PER_ROW))
      }
    }
  }

  const positioned: PositionedNode[] = []
  const levelCount = expandedLevels.length
  expandedLevels.forEach((level, levelIndex) => {
    const y = levelCount === 1 ? 50 : 18 + (levelIndex * 66) / (levelCount - 1)
    const count = level.length
    level.forEach((node, index) => {
      const x = count === 1 ? 50 : 14 + (index * 72) / (count - 1)
      positioned.push({
        node,
        x: Math.round(x * 100) / 100,
        y: Math.round(y * 100) / 100,
      })
    })
  })

  return positioned
}

function curvedPath(x1: number, y1: number, x2: number, y2: number): string {
  const dx = x2 - x1
  const dy = y2 - y1
  const mx = (x1 + x2) / 2
  const my = (y1 + y2) / 2
  const len = Math.hypot(dx, dy) || 1
  const offset = Math.min(6, len * 0.14)
  const cx = mx - (dy / len) * offset
  const cy = my + (dx / len) * offset
  return `M ${x1} ${y1} Q ${cx.toFixed(2)} ${cy.toFixed(2)} ${x2} ${y2}`
}

export function ConceptMapCanvas({
  nodes,
  edges,
  selectedNodeId,
  neighborIdSet,
  onSelectNode,
}: ConceptMapCanvasProps) {
  const [layout, setLayout] = useState<MapLayout>("radial")
  const [searchQuery, setSearchQuery] = useState("")
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const dragStateRef = useRef<{
    startX: number
    startY: number
    originX: number
    originY: number
  } | null>(null)

  const positioned = useMemo(
    () => (layout === "tree" ? computeTreePositions(nodes, edges) : computeRadialPositions(nodes)),
    [layout, nodes, edges]
  )

  const positionById = useMemo(() => {
    const map = new Map<number, PositionedNode>()
    for (const item of positioned) {
      map.set(item.node.id, item)
    }
    return map
  }, [positioned])

  const degreeById = useMemo(() => {
    const counts = new Map<number, number>()
    for (const edge of edges) {
      counts.set(edge.source_id, (counts.get(edge.source_id) ?? 0) + 1)
      counts.set(edge.target_id, (counts.get(edge.target_id) ?? 0) + 1)
    }
    return counts
  }, [edges])

  const normalizedQuery = searchQuery.trim().toLowerCase()
  const matchedIds = useMemo(() => {
    if (!normalizedQuery) {
      return null
    }
    const set = new Set<number>()
    for (const node of nodes) {
      if (node.label.toLowerCase().includes(normalizedQuery)) {
        set.add(node.id)
      }
    }
    return set
  }, [nodes, normalizedQuery])

  const hasSelection = selectedNodeId !== null

  const handleResetView = () => {
    setZoom(1)
    setPan({ x: 0, y: 0 })
  }

  const handleWheel = (event: WheelEvent<HTMLElement>) => {
    event.preventDefault()
    const delta = event.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP
    setZoom((prev) => clampZoom(prev + delta))
  }

  const handlePointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).closest("button, input")) {
      return
    }
    dragStateRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      originX: pan.x,
      originY: pan.y,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const handlePointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const drag = dragStateRef.current
    if (!drag) {
      return
    }
    setPan({
      x: drag.originX + (event.clientX - drag.startX),
      y: drag.originY + (event.clientY - drag.startY),
    })
  }

  const handlePointerUp = () => {
    dragStateRef.current = null
  }

  return (
    <section
      className="relative min-h-[460px] flex-1 cursor-grab overflow-hidden rounded-lg border border-border bg-muted/20 bg-[radial-gradient(var(--border)_1px,transparent_1px)] bg-size-[20px_20px] active:cursor-grabbing"
      aria-label="Interactive concept map"
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      <div className="absolute top-3 left-3 z-30 flex flex-wrap items-center gap-2">
        <fieldset
          aria-label="Concept map layout"
          className="flex items-center gap-0.5 rounded-md border border-border bg-card/95 p-0.5 shadow-xs backdrop-blur-xs"
        >
          <Button
            type="button"
            size="xs"
            variant={layout === "radial" ? "secondary" : "ghost"}
            aria-pressed={layout === "radial"}
            onClick={() => setLayout("radial")}
            className="rounded-sm"
          >
            Radial
          </Button>
          <Button
            type="button"
            size="xs"
            variant={layout === "tree" ? "secondary" : "ghost"}
            aria-pressed={layout === "tree"}
            onClick={() => setLayout("tree")}
            className="rounded-sm"
          >
            Tree
          </Button>
        </fieldset>

        <div className="relative flex items-center">
          <Search
            className="pointer-events-none absolute left-2 size-3.5 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="text"
            inputMode="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && matchedIds && matchedIds.size > 0) {
                const first = matchedIds.values().next().value
                if (typeof first === "number") {
                  onSelectNode(first)
                }
              }
            }}
            placeholder="Find concept..."
            aria-label="Find concept"
            className="h-7 w-40 rounded-md border-border bg-card/95 pr-6 pl-7 text-xs shadow-xs backdrop-blur-xs"
          />
          {searchQuery ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label="Clear concept search"
              onClick={() => setSearchQuery("")}
              className="absolute right-0.5 size-6 text-muted-foreground"
            >
              <X className="size-3" aria-hidden="true" />
            </Button>
          ) : null}
        </div>
      </div>

      <div
        className="absolute inset-0 origin-center transition-transform duration-150 ease-out will-change-transform motion-reduce:transition-none"
        style={{ transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})` }}
      >
        <svg
          className="pointer-events-none absolute inset-0 size-full"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <marker
              id="cm-arrow"
              viewBox="0 0 6 6"
              refX="5"
              refY="3"
              markerWidth="4"
              markerHeight="4"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 6 3 L 0 6 z" fill="currentColor" opacity="0.65" />
            </marker>
          </defs>
          {edges.map((edge) => {
            const source = positionById.get(edge.source_id)
            const target = positionById.get(edge.target_id)
            if (!source || !target) {
              return null
            }
            const isConnected =
              hasSelection &&
              (edge.source_id === selectedNodeId || edge.target_id === selectedNodeId)

            return (
              <path
                key={`${edge.source_id}-${edge.target_id}`}
                d={curvedPath(source.x, source.y, target.x, target.y)}
                fill="none"
                stroke="currentColor"
                strokeWidth={isConnected ? 0.55 : 0.28}
                markerEnd={isConnected ? "url(#cm-arrow)" : undefined}
                className={cn(
                  "transition-[color,opacity,stroke-width] duration-250 ease-out motion-reduce:transition-none",
                  isConnected
                    ? "text-primary opacity-90"
                    : hasSelection
                      ? "text-muted-foreground opacity-30"
                      : "text-muted-foreground opacity-50"
                )}
              />
            )
          })}
        </svg>

        {positioned.map(({ node, x, y }) => {
          const isSelected = node.id === selectedNodeId
          const isNeighbor = neighborIdSet.has(node.id)
          const degree = degreeById.get(node.id) ?? 0
          const isHub = !node.is_center && degree >= 3
          const matchesSearch = matchedIds ? matchedIds.has(node.id) : true
          const isDimmed = (hasSelection && !isSelected && !isNeighbor) || !matchesSearch

          return (
            <Button
              key={node.id}
              type="button"
              variant={node.is_center ? "default" : "outline"}
              onClick={() => onSelectNode(node.id)}
              aria-pressed={isSelected}
              style={{ left: `${x}%`, top: `${y}%` }}
              className={cn(
                "absolute h-auto -translate-1/2 cursor-pointer rounded-full border text-center leading-snug whitespace-normal shadow-xs transition-[background-color,border-color,color,opacity,box-shadow] duration-250 ease-out focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none active:not-aria-[haspopup]:-translate-1/2 motion-reduce:transition-none",
                node.is_center
                  ? "max-w-[172px] border-primary bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground dark:hover:bg-primary/90 dark:hover:text-primary-foreground"
                  : isHub
                    ? "max-w-[156px] border-primary/40 bg-card px-4 py-2 text-xs font-semibold text-foreground hover:border-primary/70 hover:bg-accent hover:text-foreground dark:bg-card dark:hover:bg-accent dark:hover:text-foreground"
                    : "max-w-[140px] border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:border-primary/60 hover:bg-accent hover:text-foreground dark:bg-card dark:hover:bg-accent dark:hover:text-foreground",
                isSelected && "z-20 ring-2 ring-primary/50",
                matchedIds && matchesSearch && "z-20 border-primary ring-2 ring-primary/35",
                !isSelected && isNeighbor && "z-10 border-primary/60",
                !isSelected && isNeighbor && !node.is_center && "bg-accent",
                isDimmed && "opacity-75 hover:opacity-100"
              )}
            >
              <span className="text-balance">{node.label}</span>
            </Button>
          )
        })}
      </div>

      <fieldset
        aria-label="Zoom controls"
        className="absolute top-3 right-3 z-30 flex items-center gap-0.5 rounded-md border border-border bg-card/95 p-0.5 shadow-xs backdrop-blur-xs"
      >
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          aria-label="Zoom out"
          onClick={() => setZoom((prev) => clampZoom(prev - ZOOM_STEP))}
          className="rounded-sm"
        >
          <Minus className="size-3.5" aria-hidden="true" />
        </Button>
        <span className="min-w-10 text-center font-mono text-[11px] text-muted-foreground tabular-nums">
          {Math.round(zoom * 100)}%
        </span>
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          aria-label="Zoom in"
          onClick={() => setZoom((prev) => clampZoom(prev + ZOOM_STEP))}
          className="rounded-sm"
        >
          <Plus className="size-3.5" aria-hidden="true" />
        </Button>
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          aria-label="Reset zoom"
          onClick={handleResetView}
          className="rounded-sm"
        >
          <Maximize2 className="size-3.5" aria-hidden="true" />
        </Button>
      </fieldset>
    </section>
  )
}
