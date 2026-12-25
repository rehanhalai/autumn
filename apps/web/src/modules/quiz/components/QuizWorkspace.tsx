import { AlertCircle } from "lucide-react"

import { AnswerInputBar } from "@/modules/quiz/components/AnswerInputBar"
import { FocusStack } from "@/modules/quiz/components/FocusStack"
import { QuizCompletion } from "@/modules/quiz/components/QuizCompletion"
import { QuizHeader } from "@/modules/quiz/components/QuizHeader"
import { QuizSidePanel } from "@/modules/quiz/components/QuizSidePanel"
import { useQuizSession } from "@/modules/quiz/hooks/useQuizSession"
import type { QuizAnswerEvent } from "@/modules/quiz/types"
import { Alert, AlertDescription, AlertTitle } from "@/shared/ui/alert"
import { Button } from "@/shared/ui/button"
import { Skeleton } from "@/shared/ui/skeleton"

interface QuizWorkspaceProps {
  docId: number
  shuffle?: boolean
  onBackToSummary: () => void
  onQuizAnswer?: (event: QuizAnswerEvent) => void
}

export function QuizWorkspace({
  docId,
  shuffle = true,
  onBackToSummary,
  onQuizAnswer,
}: QuizWorkspaceProps) {
  const session = useQuizSession({ docId, shuffle, onQuizAnswer })
  const currentNumber =
    session.totalCards === 0 ? 0 : Math.min(session.currentIndex + 1, session.totalCards)
  const hintLetter = session.activeCard?.answer.trim().charAt(0).toLowerCase() ?? ""

  return (
    <div className="grid flex-1 grid-cols-1 bg-background lg:grid-cols-12">
      <section
        aria-label="Quiz prompt"
        className="flex flex-col justify-between gap-6 border-b border-border p-6 lg:col-span-7 lg:border-r lg:border-b-0"
      >
        <QuizHeader
          currentNumber={currentNumber}
          totalCards={session.totalCards}
          onBackToSummary={onBackToSummary}
        />

        {session.status === "loading" ? (
          <div className="flex flex-1 flex-col justify-center gap-4 py-12" aria-busy="true">
            <Skeleton className="mx-auto h-5 w-2/3" />
            <Skeleton className="mx-auto h-8 w-5/6" />
            <Skeleton className="mx-auto h-5 w-2/3" />
          </div>
        ) : null}

        {session.status === "error" ? (
          <div className="flex flex-1 items-center justify-center">
            <Alert variant="destructive" className="max-w-md">
              <AlertCircle className="size-4" aria-hidden="true" />
              <AlertTitle>Unable to load quiz</AlertTitle>
              <AlertDescription className="mt-2 flex flex-col gap-3">
                <p>{session.errorMessage || "An unexpected error occurred."}</p>
                <div className="flex gap-2">
                  <Button type="button" size="sm" onClick={() => void session.reload()}>
                    Retry
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={onBackToSummary}>
                    Back to summary
                  </Button>
                </div>
              </AlertDescription>
            </Alert>
          </div>
        ) : null}

        {session.status === "empty" ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
            <p className="text-sm text-muted-foreground">
              No cloze cards could be generated for this document.
            </p>
            <Button type="button" variant="outline" onClick={onBackToSummary}>
              Back to summary
            </Button>
          </div>
        ) : null}

        {session.status === "completed" ? (
          <QuizCompletion
            score={session.score}
            totalCards={session.totalCards}
            elapsedSeconds={session.elapsedSeconds}
            onRetryShuffled={session.retryShuffled}
            onBackToSummary={onBackToSummary}
          />
        ) : null}

        {session.status === "active" || session.status === "checking" ? (
          <>
            <FocusStack
              cards={session.cards}
              currentIndex={session.currentIndex}
              revealedAnswer={session.revealedAnswer}
            />
            <AnswerInputBar
              value={session.answerInput}
              onChange={session.setAnswerInput}
              onSubmit={() => void session.submitAnswer()}
              onRevealHint={session.revealHint}
              hintVisible={session.hintVisible}
              hintLetter={hintLetter}
              disabled={
                session.status !== "active" ||
                session.isTransitioning ||
                session.revealedAnswer !== null
              }
            />
          </>
        ) : null}
      </section>

      <QuizSidePanel
        elapsedSeconds={session.elapsedSeconds}
        score={session.score}
        currentIndex={session.status === "completed" ? session.totalCards : session.currentIndex}
        totalCards={session.totalCards}
        mood={session.mood}
        companionMessage={session.companionMessage}
        disableSkip={
          session.status !== "active" || session.isTransitioning || session.revealedAnswer !== null
        }
        onSkip={() => void session.skipCurrentCard()}
      />
    </div>
  )
}
