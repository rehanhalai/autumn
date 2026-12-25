export type CardStatus = "active" | "skipped"

export type QuizStatus = "loading" | "active" | "checking" | "completed" | "empty" | "error"

export type CompanionMood = "judging" | "zen" | "blep" | "gamer" | "laser"

export interface QuizCard {
  id: number
  doc_id: number
  prompt: string
  answer: string
  source_sentence_id: number
  source_text: string
  status: CardStatus
}

export interface CheckAnswerResult {
  correct: boolean
  expected_answer: string
  match_score: number
}

export interface SkipCardResult {
  id: number
  status: "skipped"
}

export interface QuizAnswerEvent {
  cardId: number
  docId: number
  correct: boolean
  matchScore: number
  responseTimeMs: number
}
