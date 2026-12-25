import { ArrowLeft, X } from "lucide-react"

import { Button } from "@/shared/ui/button"

interface QuizHeaderProps {
  currentNumber: number
  totalCards: number
  onBackToSummary: () => void
}

export function QuizHeader({ currentNumber, totalCards, onBackToSummary }: QuizHeaderProps) {
  return (
    <header className="flex items-center justify-between border-b border-border pb-4">
      <div className="flex items-center gap-3">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Back to summary"
          onClick={onBackToSummary}
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
        </Button>
        <h1 className="text-sm font-medium text-foreground">
          Quiz ·{" "}
          <span className="font-mono tabular-nums">
            {totalCards > 0 ? `${currentNumber} / ${totalCards}` : "0 / 0"}
          </span>
        </h1>
      </div>

      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label="Exit quiz"
        onClick={onBackToSummary}
      >
        <X className="size-4" aria-hidden="true" />
      </Button>
    </header>
  )
}
