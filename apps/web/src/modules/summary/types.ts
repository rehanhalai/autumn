export type SourceType = "raw" | "url" | "pdf"

export type PipelineStatus = "idle" | "processing" | "done" | "error"

export interface DocumentSummary {
  id: number
  source_type: SourceType
  source_ref: string | null
  title?: string | null
  job_status?: string | null
  token_count: number
  created_at: string
  updated_at: string
}

export interface DocumentDetail extends DocumentSummary {
  cleaned_text: string
  summary: string | null
}

export type SummarySubmitPayload =
  | { sourceType: "raw"; text: string }
  | { sourceType: "url"; url: string }
  | { sourceType: "pdf"; file: File }

export interface ProgressEventItem {
  id: string
  timestamp: string
  message: string
  percent: number
}

export interface SummaryStreamCallbacks {
  onProgress: (message: string) => void
  onResourceReady?: (docId: number, tokenCount: number) => void
  onResult: (payload: { docId: number; summary: string; tokenCount: number }) => void
  onError: (message: string) => void
}
