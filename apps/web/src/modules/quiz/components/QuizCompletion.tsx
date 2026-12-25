import { RotateCcw } from "lucide-react"

import { formatElapsedTime } from "@/modules/quiz/hooks/useQuizSession"
import { Button } from "@/shared/ui/button"

interface QuizCompletionProps {
  score: number
  totalCards: number
  elapsedSeconds: number
  onRetryShuffled: () => void
  onBackToSummary: () => void
}

export function QuizCompletion({
  score,
  totalCards,
  elapsedSeconds,
  onRetryShuffled,
  onBackToSummary,
}: QuizCompletionProps) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 py-10 text-center">
      <div className="flex flex-col gap-2">
        <h2 className="text-headline-lg text-foreground">Quiz complete</h2>
        <p className="font-mono text-sm text-muted-foreground tabular-nums">
          {`Score: ${score} / ${totalCards} · Time: ${formatElapsedTime(elapsedSeconds)}`}
        </p>
      </div>

      <div className="flex items-center gap-3">
        <Button type="button" onClick={onRetryShuffled} className="gap-2">
          <RotateCcw className="size-4" aria-hidden="true" />
          <span>Retry (shuffled)</span>
        </Button>
        <Button type="button" variant="outline" onClick={onBackToSummary}>
          Back to summary
        </Button>
      </div>
    </div>
  )
}
