export interface ConceptSentence {
  id: number
  sentence_index: number
  text: string
}

export interface ConceptNode {
  id: number
  label: string
  score: number
  is_center: boolean
  sentence_ids: number[]
  sentences: ConceptSentence[]
}

export interface ConceptEdge {
  source_id: number
  target_id: number
  weight: number
}

export interface ConceptMapData {
  doc_id: number
  nodes: ConceptNode[]
  edges: ConceptEdge[]
}

export type ConceptMapStatus = "loading" | "ready" | "empty" | "error"
