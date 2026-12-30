export type QaStatus = "queued" | "running" | "completed" | "failed" | "abstained"

export interface QaCitation {
  chunk_id: number
  chunk_index: number
  snippet: string
  score: number
}

export interface QaMessage {
  id: string
  question: string
  answer: string
  status: QaStatus
  citations: QaCitation[]
  created_at: string
  liveStage?: string | null
  queuePosition?: number | null
  errorCode?: string | null
}

export interface QaAskResponse {
  message_id: string
  status: "queued" | "running"
  queue_position: number
  deduped: boolean
}
