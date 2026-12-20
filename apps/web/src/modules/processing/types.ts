export interface SentenceItem {
  id: number
  text: string
  score: number
}

export interface SummaryItem {
  text: string
  source_ids: number[]
}

export interface ProcessedDoc {
  sentences: SentenceItem[]
  summary: SummaryItem[]
}

export interface ProcessRequest {
  text: string
}
