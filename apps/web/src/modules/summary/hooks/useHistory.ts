import { useCallback, useEffect, useState } from "react"

import { deleteDocument, listDocuments } from "@/modules/summary/api/summaryStream"
import type { DocumentSummary } from "@/modules/summary/types"
import { subscribeAppEvents } from "@/shared/lib/appEvents"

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
    return subscribeAppEvents((eventName, data) => {
      if (eventName !== "job_status") {
        return
      }
      const docId = data.doc_id
      const status = data.status
      const title = data.title
      if (typeof docId !== "number" || typeof status !== "string") {
        return
      }
      setItems((prev) => {
        const exists = prev.some((item) => item.id === docId)
        if (!exists) {
          void refresh()
          return prev
        }
        return prev.map((item) =>
          item.id === docId
            ? {
                ...item,
                job_status: status,
                title: typeof title === "string" ? title : item.title,
              }
            : item
        )
      })
    })
  }, [refresh])

  return {
    items,
    isLoading,
    refresh,
    remove,
  }
}
