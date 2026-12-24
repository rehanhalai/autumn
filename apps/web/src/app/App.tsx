import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { BookOpenText } from "lucide-react"
import { Suspense, lazy } from "react"

import { SourceInput, useHistory, useSummaryPipeline } from "@/modules/summary"
import { AppShell } from "@/shared/components/app-shell"
import { ThemeProvider } from "@/shared/components/theme-provider"
import { Skeleton } from "@/shared/ui/skeleton"
import { TooltipProvider } from "@/shared/ui/tooltip"

const LazySplitWorkspace = lazy(() =>
  import("@/modules/summary/components/SplitWorkspace").then((mod) => ({
    default: mod.SplitWorkspace,
  }))
)

const queryClient = new QueryClient()

function AutumnWorkspace() {
  const history = useHistory()
  const pipeline = useSummaryPipeline({
    onIndexed: () => {
      void history.refresh()
    },
  })

  const isIdle = pipeline.status === "idle"

  return (
    <AppShell
      items={history.items}
      activeDocId={pipeline.activeDocId}
      isLoading={history.isLoading}
      onStartNew={pipeline.startNew}
      onSelectDocument={(id) => {
        void pipeline.selectDocument(id)
      }}
      onDeleteDocument={(id) => {
        void history.remove(id).then(() => {
          if (pipeline.activeDocId === id) {
            pipeline.startNew()
          }
        })
      }}
    >
      {isIdle ? (
        <div className="flex flex-1 flex-col justify-between p-6 md:p-8">
          <div className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center gap-3 text-center">
            <div className="flex size-10 items-center justify-center rounded-md border border-border bg-muted text-muted-foreground">
              <BookOpenText className="size-5" aria-hidden="true" />
            </div>
            <h1 className="text-headline-lg text-balance text-foreground">
              What would you like to summarize?
            </h1>
            <p className="text-sm text-pretty text-muted-foreground">
              Upload a PDF, paste a URL, or enter raw text below to generate a structured summary.
            </p>
          </div>

          <section aria-label="Document input" className="mx-auto w-full max-w-2xl">
            <SourceInput onSubmit={pipeline.submit} isProcessing={false} />
          </section>
        </div>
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
            onReset={pipeline.startNew}
          />
        </Suspense>
      )}
    </AppShell>
  )
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <TooltipProvider>
          <AutumnWorkspace />
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  )
}

export default App
