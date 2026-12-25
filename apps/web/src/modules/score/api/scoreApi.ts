export interface ScoreTotals {
  score: number
  total_answered: number
}

const API_BASE = "/api"

export async function fetchScore(): Promise<ScoreTotals> {
  const response = await fetch(`${API_BASE}/score`)
  if (!response.ok) {
    throw new Error(`Failed to fetch score (${response.status})`)
  }
  return (await response.json()) as ScoreTotals
}
