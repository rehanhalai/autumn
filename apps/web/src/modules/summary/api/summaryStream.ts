import type {
  DocumentDetail,
  DocumentSummary,
  SummaryStreamCallbacks,
  SummarySubmitPayload,
} from "@/modules/summary/types"

const API_BASE = "/api"

export const MAX_PDF_BYTES = 5 * 1024 * 1024

interface ApiErrorBody {
  detail?: string
}

async function parseErrorMessage(response: Response): Promise<string> {
  if (response.status === 413) {
    try {
      const body = (await response.json()) as ApiErrorBody
      return body.detail || "Input exceeds the 25,000-token or 5 MB PDF limit."
    } catch {
      return "Input exceeds the 25,000-token or 5 MB PDF limit."
    }
  }

  if (response.status === 503) {
    return "The summarization service is busy or unavailable. Please try again in a moment."
  }

  try {
    const body = (await response.json()) as ApiErrorBody
    if (body.detail) {
      return body.detail
    }
  } catch {
    // Ignore non-JSON error bodies and fall back to status text.
  }

  return `Request failed (${response.status}).`
}

function buildRequestInit(payload: SummarySubmitPayload, signal?: AbortSignal): RequestInit {
  if (payload.sourceType === "pdf") {
    const formData = new FormData()
    formData.append("file", payload.file)
    return {
      method: "POST",
      body: formData,
      signal,
    }
  }

  const body =
    payload.sourceType === "url"
      ? { source_type: "url", url: payload.url }
      : { source_type: "raw", text: payload.text }

  return {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  }
}

function formatProgressLabel(eventName: string): string | null {
  switch (eventName) {
    case "fetch_started":
      return "Fetching source..."
    case "fetch_done":
      return "Source fetched"
    case "cleaning data":
      return "Cleaned text"
    case "queued":
      return "Queued behind another job..."
    case "starting Summarizing text":
      return "Summarizing..."
    case "Summarizing progression":
      return "Finalizing summary..."
    default:
      return null
  }
}

function dispatchSseBlock(block: string, callbacks: SummaryStreamCallbacks): boolean {
  let eventName = "message"
  const dataLines: string[] = []

  for (const line of block.split("\n")) {
    if (line.startsWith("event:")) {
      eventName = line.slice(6).trim()
    } else if (line.startsWith("data:")) {
      dataLines.push(line.slice(5).trim())
    }
  }

  if (dataLines.length === 0) {
    return false
  }

  let parsed: Record<string, unknown>
  try {
    parsed = JSON.parse(dataLines.join("\n")) as Record<string, unknown>
  } catch {
    return false
  }

  if (eventName === "error") {
    const message = typeof parsed.message === "string" ? parsed.message : "Summarization failed."
    callbacks.onError(message)
    return true
  }

  if (eventName === "summary results") {
    const docId = typeof parsed.doc_id === "number" ? parsed.doc_id : 0
    const summary = typeof parsed.summary === "string" ? parsed.summary : ""
    const tokenCount = typeof parsed.token_count === "number" ? parsed.token_count : 0
    callbacks.onProgress("summarization done")
    callbacks.onResult({ docId, summary, tokenCount })
    return true
  }

  if (eventName === "starting Summarizing text" && typeof parsed.doc_id === "number") {
    callbacks.onResourceReady?.(parsed.doc_id, 0)
  }

  const label = formatProgressLabel(eventName)
  if (label) {
    callbacks.onProgress(label)
  }

  return false
}

export async function submitSummaryStream(
  payload: SummarySubmitPayload,
  callbacks: SummaryStreamCallbacks,
  signal?: AbortSignal
): Promise<void> {
  const response = await fetch(`${API_BASE}/summary`, buildRequestInit(payload, signal))
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response))
  }

  if (!response.body) {
    throw new Error("Streaming response body is unavailable.")
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ""
  let terminalReached = false

  while (!terminalReached) {
    const { done, value } = await reader.read()
    if (done) {
      break
    }

    buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n")

    let boundary = buffer.indexOf("\n\n")
    while (boundary !== -1) {
      const block = buffer.slice(0, boundary).trim()
      buffer = buffer.slice(boundary + 2)
      if (block) {
        terminalReached = dispatchSseBlock(block, callbacks)
        if (terminalReached) {
          break
        }
      }
      boundary = buffer.indexOf("\n\n")
    }
  }

  if (!terminalReached && buffer.trim()) {
    dispatchSseBlock(buffer.trim(), callbacks)
  }
}

export interface SubmitSummaryResponse {
  doc_id: number
  job_id: number
  status: string
}

export async function submitSummary(
  payload: SummarySubmitPayload,
  signal?: AbortSignal
): Promise<SubmitSummaryResponse> {
  const response = await fetch(`${API_BASE}/summary`, buildRequestInit(payload, signal))
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response))
  }
  return (await response.json()) as SubmitSummaryResponse
}

export async function listDocuments(): Promise<DocumentSummary[]> {
  const response = await fetch(`${API_BASE}/documents`)
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response))
  }
  return (await response.json()) as DocumentSummary[]
}

export async function getDocument(documentId: number): Promise<DocumentDetail> {
  const response = await fetch(`${API_BASE}/documents/${documentId}`)
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response))
  }
  return (await response.json()) as DocumentDetail
}

export async function deleteDocument(documentId: number): Promise<void> {
  const response = await fetch(`${API_BASE}/documents/${documentId}`, {
    method: "DELETE",
  })
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response))
  }
}
