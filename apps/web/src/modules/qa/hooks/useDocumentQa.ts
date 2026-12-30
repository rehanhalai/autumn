import { useCallback, useEffect, useRef, useState } from "react"

import { askDocumentQuestion, listDocumentQa } from "@/modules/qa/api/qaApi"
import type { QaCitation, QaMessage } from "@/modules/qa/types"
import { subscribeAppEvents, type AppSseEventName } from "@/shared/lib/appEvents"

interface BufferedEvent {
  eventName: AppSseEventName
  data: Record<string, unknown>
}

function applyQaEventToMessage(
  msg: QaMessage,
  eventName: AppSseEventName,
  data: Record<string, unknown>
): QaMessage {
  switch (eventName) {
    case "qa.indexing":
      return {
        ...msg,
        status: "running",
        liveStage:
          typeof data.message === "string" ? data.message : "Indexing document for search...",
        queuePosition: null,
      }
    case "qa.queued":
      return {
        ...msg,
        status: "queued",
        queuePosition: typeof data.position === "number" ? data.position : msg.queuePosition,
        liveStage: null,
      }
    case "qa.retrieving":
      return {
        ...msg,
        status: "running",
        liveStage:
          typeof data.message === "string" ? data.message : "Searching relevant passages...",
        queuePosition: null,
      }
    case "qa.citations":
      return {
        ...msg,
        citations: Array.isArray(data.items) ? (data.items as QaCitation[]) : msg.citations,
      }
    case "qa.token":
      return {
        ...msg,
        status: "running",
        liveStage: null,
        queuePosition: null,
        answer: msg.answer + (typeof data.text === "string" ? data.text : ""),
      }
    case "qa.done":
      return {
        ...msg,
        status: data.status === "abstained" ? "abstained" : "completed",
        answer: typeof data.answer === "string" ? data.answer : msg.answer,
        citations: Array.isArray(data.citations) ? (data.citations as QaCitation[]) : msg.citations,
        liveStage: null,
        queuePosition: null,
      }
    case "qa.error":
      return {
        ...msg,
        status: "failed",
        answer: typeof data.message === "string" ? data.message : "Failed to answer question.",
        errorCode: typeof data.code === "string" ? data.code : null,
        liveStage: null,
        queuePosition: null,
      }
    default:
      return msg
  }
}

export function useDocumentQa(activeDocId: number | null) {
  const [messages, setMessages] = useState<QaMessage[]>([])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [focusedMessageId, setFocusedMessageId] = useState<string | null>(null)
  const [isChatView, setIsChatView] = useState(false)

  // Buffer unrecognized qa.* events arriving before POST /qa returns 202.
  const eventBufferRef = useRef<Map<string, BufferedEvent[]>>(new Map())
  const activeDocIdRef = useRef<number | null>(activeDocId)
  const [trackedDocId, setTrackedDocId] = useState<number | null>(activeDocId)

  // Reset UI state when active document changes without synchronous setState in an effect.
  if (trackedDocId !== activeDocId) {
    setTrackedDocId(activeDocId)
    setIsChatView(false)
    setSubmitError(null)
    setFocusedMessageId(null)
    setMessages([])
  }

  // Sync ref and reload persisted history when doc changes.
  useEffect(() => {
    activeDocIdRef.current = activeDocId
    eventBufferRef.current.clear()

    if (activeDocId === null) {
      return
    }

    let cancelled = false
    void listDocumentQa(activeDocId)
      .then((history) => {
        if (!cancelled) {
          setMessages(history)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setMessages([])
        }
      })

    return () => {
      cancelled = true
    }
  }, [activeDocId])

  // Subscribe to qa.* events on the single app-wide SSE connection.
  useEffect(() => {
    if (activeDocId === null) {
      return
    }
    const targetDocId = activeDocId

    return subscribeAppEvents((eventName, data) => {
      if (!eventName.startsWith("qa.")) {
        return
      }
      if (data.doc_id !== targetDocId) {
        return
      }
      const messageId = typeof data.message_id === "string" ? data.message_id : null
      if (!messageId) {
        return
      }

      setMessages((prev) => {
        const idx = prev.findIndex((m) => m.id === messageId)
        if (idx === -1) {
          const existing = eventBufferRef.current.get(messageId) ?? []
          existing.push({ eventName, data })
          eventBufferRef.current.set(messageId, existing)
          return prev
        }
        const next = [...prev]
        next[idx] = applyQaEventToMessage(next[idx], eventName, data)
        return next
      })
    })
  }, [activeDocId])

  const submitQuestion = useCallback(
    async (rawQuestion: string) => {
      const trimmed = rawQuestion.trim()
      if (!trimmed || activeDocId === null) {
        return false
      }
      if (trimmed.length > 500) {
        return false
      }

      setIsSubmitting(true)
      setSubmitError(null)
      setIsChatView(true)

      try {
        const result = await askDocumentQuestion(activeDocId, trimmed)
        const buffered = eventBufferRef.current.get(result.message_id) ?? []
        eventBufferRef.current.delete(result.message_id)

        setMessages((prev) => {
          const existingIdx = prev.findIndex((m) => m.id === result.message_id)
          if (existingIdx !== -1 || result.deduped) {
            setFocusedMessageId(result.message_id)
            if (existingIdx === -1) {
              // Refetch if deduped message isn't in local state yet.
              void listDocumentQa(activeDocId)
                .then((history) => {
                  if (activeDocIdRef.current === activeDocId) {
                    setMessages(history)
                  }
                })
                .catch(() => {})
              return prev
            }
            const next = [...prev]
            next[existingIdx] = buffered.reduce(
              (acc, evt) => applyQaEventToMessage(acc, evt.eventName, evt.data),
              next[existingIdx]
            )
            return next
          }

          let created: QaMessage = {
            id: result.message_id,
            question: trimmed,
            answer: "",
            status: result.status,
            citations: [],
            created_at: new Date().toISOString(),
            queuePosition: result.status === "queued" ? result.queue_position : null,
            liveStage: null,
          }
          created = buffered.reduce(
            (acc, evt) => applyQaEventToMessage(acc, evt.eventName, evt.data),
            created
          )
          setFocusedMessageId(created.id)
          return [...prev, created]
        })
        return true
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to submit question."
        setSubmitError(message)
        return false
      } finally {
        setIsSubmitting(false)
      }
    },
    [activeDocId]
  )

  return {
    messages,
    isSubmitting,
    submitError,
    focusedMessageId,
    isChatView,
    setIsChatView,
    submitQuestion,
    clearSubmitError: () => setSubmitError(null),
  }
}
