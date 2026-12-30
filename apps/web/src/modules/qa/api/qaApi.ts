import type { QaAskResponse, QaMessage } from "@/modules/qa/types"

const API_BASE = "/api"

export class QaHttpError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = "QaHttpError"
    this.status = status
  }
}

export async function askDocumentQuestion(docId: number, question: string): Promise<QaAskResponse> {
  const response = await fetch(`${API_BASE}/documents/${docId}/qa`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question }),
  })

  if (!response.ok) {
    if (response.status === 409) {
      throw new QaHttpError(409, "This document is still processing. Try again in a moment.")
    }
    if (response.status === 429) {
      throw new QaHttpError(429, "Queue is full. Wait for a running question to finish.")
    }
    let detail = `Request failed (${response.status}).`
    try {
      const body = (await response.json()) as { detail?: string }
      if (body.detail) {
        detail = body.detail
      }
    } catch {
      // Ignore non-JSON error bodies.
    }
    throw new QaHttpError(response.status, detail)
  }

  return (await response.json()) as QaAskResponse
}

export async function listDocumentQa(docId: number): Promise<QaMessage[]> {
  const response = await fetch(`${API_BASE}/documents/${docId}/qa`)
  if (!response.ok) {
    throw new QaHttpError(response.status, `Failed to load Q&A history (${response.status}).`)
  }
  return (await response.json()) as QaMessage[]
}
