import type { CheckAnswerResult, QuizCard, SkipCardResult } from "@/modules/quiz/types"

const API_BASE = "/api"

async function parseError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { detail?: string }
    if (body.detail) {
      return body.detail
    }
  } catch {
    // Ignore non-JSON error payloads.
  }
  return `Request failed with status ${response.status}`
}

export async function generateOrLoadCards(docId: number): Promise<QuizCard[]> {
  const response = await fetch(`${API_BASE}/documents/${docId}/cards`, {
    method: "POST",
  })
  if (!response.ok) {
    throw new Error(await parseError(response))
  }
  return (await response.json()) as QuizCard[]
}

export async function fetchActiveCards(docId: number): Promise<QuizCard[]> {
  const response = await fetch(`${API_BASE}/documents/${docId}/cards`)
  if (!response.ok) {
    throw new Error(await parseError(response))
  }
  return (await response.json()) as QuizCard[]
}

export async function checkCardAnswer(
  cardId: number,
  userAnswer: string,
  responseTimeMs: number
): Promise<CheckAnswerResult> {
  const response = await fetch(`${API_BASE}/cards/${cardId}/check`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      user_answer: userAnswer,
      response_time_ms: responseTimeMs,
    }),
  })
  if (!response.ok) {
    throw new Error(await parseError(response))
  }
  return (await response.json()) as CheckAnswerResult
}

export async function skipQuizCard(cardId: number): Promise<SkipCardResult> {
  const response = await fetch(`${API_BASE}/cards/${cardId}/skip`, {
    method: "PATCH",
  })
  if (!response.ok) {
    throw new Error(await parseError(response))
  }
  return (await response.json()) as SkipCardResult
}
