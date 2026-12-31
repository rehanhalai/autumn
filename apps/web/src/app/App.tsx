import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { BookOpenText } from "lucide-react"
import { Suspense, lazy, useEffect, useState } from "react"
import { BrowserRouter, Navigate, Route, Routes, useNavigate, useParams } from "react-router-dom"

import type { QuizAnswerEvent } from "@/modules/quiz/types"
import { fetchScore } from "@/modules/score"
import { SourceInput, useHistory, useSummaryPipeline } from "@/modules/summary"
import type { SummarySubmitPayload } from "@/modules/summary/types"
import { AppShell } from "@/shared/components/app-shell"
import { VisualPrefsProvider } from "@/shared/components/visual-prefs-provider"
import { Skeleton } from "@/shared/ui/skeleton"
import { TooltipProvider } from "@/shared/ui/tooltip"

const LazySplitWorkspace = lazy(() =>
  import("@/modules/summary/components/SplitWorkspace").then((mod) => ({
    default: mod.SplitWorkspace,
  }))
)

const LazyQuizWorkspace = lazy(() =>
  import("@/modules/quiz/components/QuizWorkspace").then((mod) => ({
    default: mod.QuizWorkspace,
  }))
)

const LazyConceptMapWorkspace = lazy(() =>
  import("@/modules/concept-map/components/ConceptMapWorkspace").then((mod) => ({
    default: mod.ConceptMapWorkspace,
  }))
)

const queryClient = new QueryClient()

interface DocumentSummaryRouteProps {
  pipeline: ReturnType<typeof useSummaryPipeline>
  onStartNew: () => void
}

function DocumentSummaryRoute({ pipeline, onStartNew }: DocumentSummaryRouteProps) {
  const { docId: rawDocId } = useParams()
  const navigate = useNavigate()
  const parsedDocId = Number(rawDocId)
  const isValidId = Number.isInteger(parsedDocId) && parsedDocId > 0
  const { activeDocId, selectDocument, status } = pipeline

  useEffect(() => {
    if (!isValidId) {
      return
    }
    if (activeDocId !== parsedDocId && status !== "processing") {
      void selectDocument(parsedDocId)
    }
  }, [activeDocId, isValidId, parsedDocId, selectDocument, status])

  if (!isValidId) {
    return <Navigate to="/" replace />
  }

  return (
    <Suspense
      fallback={
        <div className="grid flex-1 grid-cols-1 gap-4 p-6 lg:grid-cols-2">
          <Skeleton className="size-full min-h-72 rounded-xl" />
          <Skeleton className="size-full min-h-72 rounded-xl" />
        </div>
      }
    >
      <LazySplitWorkspace
        status={pipeline.status === "idle" ? "processing" : pipeline.status}
        sourceType={pipeline.sourceType}
        resourceText={pipeline.resourceText}
        summaryText={pipeline.summaryText}
        progressEvents={pipeline.progressEvents}
        durationSeconds={pipeline.durationSeconds}
        tokenCount={pipeline.tokenCount}
        errorMessage={pipeline.errorMessage}
        activeDocId={pipeline.activeDocId ?? parsedDocId}
        onReset={onStartNew}
        onViewConceptMap={(targetDocId) => {
          const id = targetDocId ?? parsedDocId
          void navigate(`/documents/${id}/concept-map`)
        }}
        onGenerateFlashNotes={(targetDocId) => {
          const id = targetDocId ?? parsedDocId
          void navigate(`/documents/${id}/quiz`)
        }}
      />
    </Suspense>
  )
}

interface QuizRouteProps {
  onQuizAnswer: (event: QuizAnswerEvent) => void
}

function ConceptMapRoute() {
  const { docId: rawDocId } = useParams()
  const navigate = useNavigate()
  const parsedDocId = Number(rawDocId)

  if (!Number.isInteger(parsedDocId) || parsedDocId <= 0) {
    return <Navigate to="/" replace />
  }

  return (
    <Suspense
      fallback={
        <div className="grid flex-1 grid-cols-1 gap-4 p-6 lg:grid-cols-12">
          <Skeleton className="size-full min-h-72 rounded-xl lg:col-span-8" />
          <Skeleton className="size-full min-h-72 rounded-xl lg:col-span-4" />
        </div>
      }
    >
      <LazyConceptMapWorkspace
        docId={parsedDocId}
        onBackToSummary={() => {
          void navigate(`/documents/${parsedDocId}`)
        }}
      />
    </Suspense>
  )
}

function QuizRoute({ onQuizAnswer }: QuizRouteProps) {
  const { docId: rawDocId } = useParams()
  const navigate = useNavigate()
  const parsedDocId = Number(rawDocId)

  if (!Number.isInteger(parsedDocId) || parsedDocId <= 0) {
    return <Navigate to="/" replace />
  }

  return (
    <Suspense
      fallback={
        <div className="grid flex-1 grid-cols-1 gap-4 p-6 lg:grid-cols-12">
          <Skeleton className="size-full min-h-72 rounded-xl lg:col-span-7" />
          <Skeleton className="size-full min-h-72 rounded-xl lg:col-span-5" />
        </div>
      }
    >
      <LazyQuizWorkspace
        docId={parsedDocId}
        onBackToSummary={() => {
          void navigate(`/documents/${parsedDocId}`)
        }}
        onQuizAnswer={onQuizAnswer}
      />
    </Suspense>
  )
}

function AutumnWorkspace() {
  const navigate = useNavigate()
  const history = useHistory()
  const [totalScore, setTotalScore] = useState<number | null>(null)
  const pipeline = useSummaryPipeline({
    onIndexed: () => {
      void history.refresh()
    },
  })

  useEffect(() => {
    let cancelled = false
    fetchScore()
      .then((totals) => {
        if (!cancelled) {
          setTotalScore(totals.score)
        }
      })
      .catch(() => {
        // Fail quietly so sidebar score errors never block reading or quizzing.
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (pipeline.status === "done" && pipeline.activeDocId !== null) {
      const target = `/documents/${pipeline.activeDocId}`
      if (window.location.pathname === "/summarize") {
        void navigate(target, { replace: true })
      }
    }
  }, [navigate, pipeline.activeDocId, pipeline.status])

  const handleStartNew = () => {
    pipeline.startNew()
    void navigate("/")
  }

  const handleSubmit = (payload: SummarySubmitPayload) => {
    void navigate("/summarize")
    void pipeline.submit(payload)
  }

  return (
    <AppShell
      items={history.items}
      activeDocId={pipeline.activeDocId}
      isLoading={history.isLoading}
      totalScore={totalScore}
      onStartNew={handleStartNew}
      onSelectDocument={(id) => {
        void pipeline.selectDocument(id)
        void navigate(`/documents/${id}`)
      }}
      onDeleteDocument={(id) => {
        void history.remove(id).then(() => {
          if (pipeline.activeDocId === id) {
            handleStartNew()
          }
        })
      }}
    >
      <Routes>
        <Route
          path="/"
          element={
            <div className="flex flex-1 flex-col justify-between p-6 md:p-8">
              <div className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center gap-3 text-center">
                <div className="flex size-10 items-center justify-center rounded-md border border-border bg-muted text-muted-foreground">
                  <BookOpenText className="size-5" aria-hidden="true" />
                </div>
                <h1 className="text-headline-lg text-balance text-foreground">
                  What would you like to summarize?
                </h1>
                <p className="text-sm text-pretty text-muted-foreground">
                  Upload a PDF, paste a URL, or enter raw text below to generate a structured
                  summary.
                </p>
              </div>

              <section aria-label="Document input" className="mx-auto w-full max-w-2xl">
                <SourceInput onSubmit={handleSubmit} isProcessing={false} />
              </section>
            </div>
          }
        />

        <Route
          path="/summarize"
          element={
            pipeline.status === "idle" ? (
              <Navigate to="/" replace />
            ) : (
              <Suspense
                fallback={
                  <div className="grid flex-1 grid-cols-1 gap-4 p-6 lg:grid-cols-2">
                    <Skeleton className="size-full min-h-72 rounded-xl" />
                    <Skeleton className="size-full min-h-72 rounded-xl" />
                  </div>
                }
              >
                <LazySplitWorkspace
                  status={pipeline.status}
                  sourceType={pipeline.sourceType}
                  resourceText={pipeline.resourceText}
                  summaryText={pipeline.summaryText}
                  progressEvents={pipeline.progressEvents}
                  durationSeconds={pipeline.durationSeconds}
                  tokenCount={pipeline.tokenCount}
                  errorMessage={pipeline.errorMessage}
                  activeDocId={pipeline.activeDocId}
                  onReset={handleStartNew}
                  onViewConceptMap={(docId) => {
                    if (docId !== null) {
                      void navigate(`/documents/${docId}/concept-map`)
                    }
                  }}
                  onGenerateFlashNotes={(docId) => {
                    if (docId !== null) {
                      void navigate(`/documents/${docId}/quiz`)
                    }
                  }}
                />
              </Suspense>
            )
          }
        />

        <Route
          path="/documents/:docId"
          element={<DocumentSummaryRoute pipeline={pipeline} onStartNew={handleStartNew} />}
        />

        <Route path="/documents/:docId/concept-map" element={<ConceptMapRoute />} />

        <Route
          path="/documents/:docId/quiz"
          element={
            <QuizRoute
              onQuizAnswer={(event) => {
                setTotalScore(event.score)
              }}
            />
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  )
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <VisualPrefsProvider>
        <TooltipProvider>
          <BrowserRouter>
            <AutumnWorkspace />
          </BrowserRouter>
        </TooltipProvider>
      </VisualPrefsProvider>
    </QueryClientProvider>
  )
}

export default App
