import { useCallback, useEffect, useRef, useState } from "react"

import { getDocument, submitSummaryStream } from "@/modules/summary/api/summaryStream"
import type {
  PipelineStatus,
  ProgressEventItem,
  SourceType,
  SummarySubmitPayload,
} from "@/modules/summary/types"

interface UseSummaryPipelineOptions {
  onIndexed?: () => void
}

function getPreviewText(payload: SummarySubmitPayload): string {
  switch (payload.sourceType) {
    case "raw":
      return payload.text
    case "url":
      return `Source URL: ${payload.url}`
    case "pdf":
      return `PDF document: ${payload.file.name}`
  }
}

function formatTimestamp(): string {
  return new Date().toTimeString().slice(0, 8)
}

function estimateProgressPercent(message: string, previousPercent: number): number {
  const lower = message.toLowerCase()
  if (lower.includes("preparing")) return 15
  if (lower.includes("fetching")) return 30
  if (lower.includes("fetched")) return 45
  if (lower.includes("cleaned")) return 60
  if (lower.includes("summarizing")) return 75
  if (lower.includes("finalizing")) return 90
  return Math.min(95, previousPercent + 10)
}

export function useSummaryPipeline(options: UseSummaryPipelineOptions = {}) {
  const { onIndexed } = options
  const [status, setStatus] = useState<PipelineStatus>("idle")
  const [sourceType, setSourceType] = useState<SourceType>("raw")
  const [resourceText, setResourceText] = useState("")
  const [summaryText, setSummaryText] = useState("")
  const [progressEvents, setProgressEvents] = useState<ProgressEventItem[]>([])
  const [durationSeconds, setDurationSeconds] = useState<number | null>(null)
  const [tokenCount, setTokenCount] = useState<number | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [activeDocId, setActiveDocId] = useState<number | null>(null)

  const abortRef = useRef<AbortController | null>(null)
  const pollTimerRef = useRef<number | null>(null)

  const clearPoll = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearTimeout(pollTimerRef.current)
      pollTimerRef.current = null
    }
  }, [])

  useEffect(() => clearPoll, [clearPoll])

  const startNew = useCallback(() => {
    clearPoll()
    abortRef.current?.abort()
    abortRef.current = null
    setStatus("idle")
    setSourceType("raw")
    setResourceText("")
    setSummaryText("")
    setProgressEvents([])
    setDurationSeconds(null)
    setTokenCount(null)
    setErrorMessage(null)
    setActiveDocId(null)
  }, [clearPoll])

  const submit = useCallback(
    async (payload: SummarySubmitPayload) => {
      clearPoll()
      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller
      const startedAt = Date.now()

      setStatus("processing")
      setSourceType(payload.sourceType)
      setResourceText(getPreviewText(payload))
      setSummaryText("")
      setDurationSeconds(null)
      setTokenCount(null)
      setProgressEvents([
        {
          id: `${startedAt}-init`,
          timestamp: formatTimestamp(),
          message: "Preparing input...",
          percent: 15,
        },
      ])
      setErrorMessage(null)
      setActiveDocId(null)

      let failed = false

      try {
        await submitSummaryStream(
          payload,
          {
            onProgress: (message) => {
              setProgressEvents((prev) => {
                const last = prev[prev.length - 1]
                if (last?.message === message) {
                  return prev
                }
                const nextPercent = estimateProgressPercent(message, last?.percent ?? 15)
                return [
                  ...prev,
                  {
                    id: `${Date.now()}-${prev.length}`,
                    timestamp: formatTimestamp(),
                    message,
                    percent: nextPercent,
                  },
                ]
              })
            },
            onResourceReady: (docId, count) => {
              setActiveDocId(docId)
              if (count > 0) {
                setTokenCount(count)
              }
              onIndexed?.()
              void getDocument(docId)
                .then((doc) => {
                  if (!controller.signal.aborted && doc.cleaned_text) {
                    setResourceText(doc.cleaned_text)
                  }
                })
                .catch(() => {
                  // Keep preview text if detail fetch fails mid-stream.
                })
            },
            onResult: ({ docId, summary, tokenCount: resultTokens }) => {
              setActiveDocId(docId)
              setSummaryText(summary)
              setTokenCount(resultTokens)
              setDurationSeconds(Number(((Date.now() - startedAt) / 1000).toFixed(1)))
              setStatus("done")
              onIndexed?.()
            },
            onError: (message) => {
              failed = true
              setErrorMessage(message)
              setStatus("error")
            },
          },
          controller.signal
        )
      } catch (err) {
        if (controller.signal.aborted || failed) {
          return
        }
        const message = err instanceof Error ? err.message : "Failed to summarize input."
        setErrorMessage(message)
        setStatus("error")
      }
    },
    [clearPoll, onIndexed]
  )

  const selectDocument = useCallback(
    async (documentId: number) => {
      clearPoll()
      abortRef.current?.abort()
      abortRef.current = null

      setStatus("processing")
      setResourceText("")
      setSummaryText("")
      setProgressEvents([
        {
          id: `${Date.now()}-load`,
          timestamp: formatTimestamp(),
          message: "Loading saved document...",
          percent: 50,
        },
      ])
      setDurationSeconds(null)
      setTokenCount(null)
      setErrorMessage(null)
      setActiveDocId(documentId)

      const fetchAndSync = async (isPoll: boolean) => {
        try {
          const doc = await getDocument(documentId)
          setSourceType(doc.source_type)
          setResourceText(doc.cleaned_text)
          setTokenCount(doc.token_count)

          if (doc.summary !== null) {
            setSummaryText(doc.summary)
            setProgressEvents([])
            setStatus("done")
            onIndexed?.()
            return
          }

          setSummaryText("")
          setStatus("processing")
          if (!isPoll) {
            setProgressEvents([
              {
                id: `${Date.now()}-pending`,
                timestamp: formatTimestamp(),
                message: "Summarizing in background...",
                percent: 75,
              },
            ])
          }
          pollTimerRef.current = window.setTimeout(() => {
            void fetchAndSync(true)
          }, 3000)
        } catch (err) {
          const message = err instanceof Error ? err.message : "Failed to load document."
          setErrorMessage(message)
          setStatus("error")
        }
      }

      await fetchAndSync(false)
    },
    [clearPoll, onIndexed]
  )

  return {
    status,
    sourceType,
    resourceText,
    summaryText,
    progressEvents,
    durationSeconds,
    tokenCount,
    errorMessage,
    activeDocId,
    submit,
    startNew,
    selectDocument,
  }
}
