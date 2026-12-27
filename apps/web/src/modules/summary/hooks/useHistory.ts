import { useCallback, useEffect, useState } from "react"

import { deleteDocument, listDocuments } from "@/modules/summary/api/summaryStream"
import type { DocumentSummary } from "@/modules/summary/types"

export function useHistory() {
  const [items, setItems] = useState<DocumentSummary[]>([])
  const [isLoading, setIsLoading] = useState(true)

  const refresh = useCallback(async () => {
    try {
      const docs = await listDocuments()
      setItems(docs)
    } catch {
      // Keep existing list if background history refresh fails.
    } finally {
      setIsLoading(false)
    }
  }, [])

  const remove = useCallback(async (documentId: number) => {
    await deleteDocument(documentId)
    setItems((prev) => prev.filter((item) => item.id !== documentId))
  }, [])

  useEffect(() => {
    let active = true
    listDocuments()
      .then((docs) => {
        if (active) {
          setItems(docs)
        }
      })
      .catch(() => {
        // Keep empty list if initial history fetch fails.
      })
      .finally(() => {
        if (active) {
          setIsLoading(false)
        }
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (typeof EventSource === "undefined") {
      return
    }
    const source = new EventSource("/api/jobs/events")

    const handleJobStatus = (event: MessageEvent<string>) => {
      try {
        const data = JSON.parse(event.data) as {
          doc_id?: number
          status?: string
          title?: string | null
        }
        if (typeof data.doc_id !== "number" || !data.status) {
          return
        }
        setItems((prev) => {
          const exists = prev.some((item) => item.id === data.doc_id)
          if (!exists) {
            void refresh()
            return prev
          }
          return prev.map((item) =>
            item.id === data.doc_id
              ? {
                  ...item,
                  job_status: data.status,
                  title: data.title ?? item.title,
                }
              : item
          )
        })
      } catch {
        // Ignore malformed SSE payloads.
      }
    }

    source.addEventListener("job_status", handleJobStatus)
    return () => {
      source.removeEventListener("job_status", handleJobStatus)
      source.close()
    }
  }, [refresh])

  return {
    items,
    isLoading,
    refresh,
    remove,
  }
}
