import type { ConceptMapData } from "@/modules/concept-map/types"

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

export async function fetchConceptMap(docId: number): Promise<ConceptMapData> {
  const response = await fetch(`${API_BASE}/documents/${docId}/concept-map`)
  if (!response.ok) {
    throw new Error(await parseError(response))
  }
  return (await response.json()) as ConceptMapData
}
