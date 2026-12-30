/** Single app-wide EventSource multiplexer for job_status and qa.* events. */

export const APP_SSE_EVENTS = [
  "job_status",
  "qa.indexing",
  "qa.queued",
  "qa.retrieving",
  "qa.citations",
  "qa.token",
  "qa.done",
  "qa.error",
] as const

export type AppSseEventName = (typeof APP_SSE_EVENTS)[number]

export type AppSseListener = (eventName: AppSseEventName, data: Record<string, unknown>) => void

let sharedSource: EventSource | null = null
const listeners = new Set<AppSseListener>()
const attachedHandlers = new Map<AppSseEventName, (event: MessageEvent<string>) => void>()

function ensureConnection(): void {
  if (sharedSource || typeof EventSource === "undefined") {
    return
  }
  const source = new EventSource("/api/jobs/events")
  for (const eventName of APP_SSE_EVENTS) {
    const handler = (event: MessageEvent<string>) => {
      try {
        const parsed = JSON.parse(event.data) as Record<string, unknown>
        for (const listener of listeners) {
          listener(eventName, parsed)
        }
      } catch {
        // Ignore malformed SSE payloads.
      }
    }
    attachedHandlers.set(eventName, handler)
    source.addEventListener(eventName, handler)
  }
  sharedSource = source
}

function teardownIfIdle(): void {
  if (listeners.size > 0 || !sharedSource) {
    return
  }
  for (const [eventName, handler] of attachedHandlers.entries()) {
    sharedSource.removeEventListener(eventName, handler)
    attachedHandlers.delete(eventName)
  }
  sharedSource.close()
  sharedSource = null
}

/** Subscribe to the single app-wide SSE connection without opening extra streams. */
export function subscribeAppEvents(listener: AppSseListener): () => void {
  listeners.add(listener)
  ensureConnection()
  return () => {
    listeners.delete(listener)
    teardownIfIdle()
  }
}
