import { useMutation } from "@tanstack/react-query"

import type { ProcessedDoc, ProcessRequest } from "@/modules/processing/types"

export async function processText(payload: ProcessRequest): Promise<ProcessedDoc> {
  const response = await fetch("/api/process", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  })

  if (!response.ok) {
    let message = `Request failed (${response.status})`
    try {
      const data = (await response.json()) as { detail?: string }
      if (data.detail) {
        message = data.detail
      }
    } catch {
      // Keep default status message when body is not JSON
    }
    throw new Error(message)
  }

  return (await response.json()) as ProcessedDoc
}

export function useProcessText() {
  return useMutation({
    mutationFn: processText,
  })
}
