import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import { fetchConceptMap } from "@/modules/concept-map/api/conceptMapApi"
import type { ConceptEdge, ConceptMapStatus, ConceptNode } from "@/modules/concept-map/types"

export function useConceptMap(docId: number) {
  const [status, setStatus] = useState<ConceptMapStatus>("loading")
  const [nodes, setNodes] = useState<ConceptNode[]>([])
  const [edges, setEdges] = useState<ConceptEdge[]>([])
  const [selectedNodeId, setSelectedNodeId] = useState<number | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const requestIdRef = useRef(0)

  const applySuccess = useCallback((nextNodes: ConceptNode[], nextEdges: ConceptEdge[]) => {
    setNodes(nextNodes)
    setEdges(nextEdges)
    if (nextNodes.length === 0) {
      setSelectedNodeId(null)
      setStatus("empty")
      return
    }
    const centerNode = nextNodes.find((node) => node.is_center) ?? nextNodes[0]
    setSelectedNodeId(centerNode.id)
    setStatus("ready")
  }, [])

  const applyError = useCallback((error: unknown) => {
    setNodes([])
    setEdges([])
    setSelectedNodeId(null)
    setErrorMessage(error instanceof Error ? error.message : "Unable to load concept map.")
    setStatus("error")
  }, [])

  useEffect(() => {
    const requestId = requestIdRef.current + 1
    requestIdRef.current = requestId

    fetchConceptMap(docId)
      .then((data) => {
        if (requestId === requestIdRef.current) {
          applySuccess(data.nodes, data.edges)
        }
      })
      .catch((error: unknown) => {
        if (requestId === requestIdRef.current) {
          applyError(error)
        }
      })

    return () => {
      requestIdRef.current += 1
    }
  }, [docId, applyError, applySuccess])

  const selectedNode = useMemo(
    () => nodes.find((node) => node.id === selectedNodeId) ?? null,
    [nodes, selectedNodeId]
  )

  const connectedNodes = useMemo(() => {
    if (selectedNodeId === null) {
      return []
    }
    const neighborIds = new Set<number>()
    for (const edge of edges) {
      if (edge.source_id === selectedNodeId) {
        neighborIds.add(edge.target_id)
      } else if (edge.target_id === selectedNodeId) {
        neighborIds.add(edge.source_id)
      }
    }
    return nodes.filter((node) => neighborIds.has(node.id))
  }, [edges, nodes, selectedNodeId])

  const neighborIdSet = useMemo(
    () => new Set(connectedNodes.map((node) => node.id)),
    [connectedNodes]
  )

  const selectNode = useCallback((nodeId: number) => {
    setSelectedNodeId(nodeId)
  }, [])

  const clearSelection = useCallback(() => {
    setSelectedNodeId(null)
  }, [])

  const reload = useCallback(() => {
    const requestId = requestIdRef.current + 1
    requestIdRef.current = requestId
    setStatus("loading")
    setErrorMessage(null)

    fetchConceptMap(docId)
      .then((data) => {
        if (requestId === requestIdRef.current) {
          applySuccess(data.nodes, data.edges)
        }
      })
      .catch((error: unknown) => {
        if (requestId === requestIdRef.current) {
          applyError(error)
        }
      })
  }, [docId, applyError, applySuccess])

  return {
    status,
    nodes,
    edges,
    selectedNodeId,
    selectedNode,
    connectedNodes,
    neighborIdSet,
    errorMessage,
    selectNode,
    clearSelection,
    reload,
  }
}
