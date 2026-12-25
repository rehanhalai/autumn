import { formatElapsedTime } from "@/modules/quiz/hooks/useQuizSession"
import type { CompanionMood } from "@/modules/quiz/types"
import { Button } from "@/shared/ui/button"

const COMPANION_ASSETS: Record<CompanionMood, { src: string; alt: string }> = {
  judging: {
    src: "/images/companion/judging.webp",
    alt: "Judging cat companion",
  },
  blep: {
    src: "/images/companion/blep.webp",
    alt: "Mocking blep cat companion",
  },
  laser: {
    src: "/images/companion/laser.webp",
    alt: "Laser eyes cat companion",
  },
  gamer: {
    src: "/images/companion/gamer.webp",
    alt: "Gamer cat companion with headphones",
  },
  zen: {
    src: "/images/companion/zen.webp",
    alt: "Peaceful zen cat companion",
  },
}

interface QuizSidePanelProps {
  elapsedSeconds: number
  score: number
  currentIndex: number
  totalCards: number
  mood: CompanionMood
  companionMessage: string
  disableSkip: boolean
  onSkip: () => void
}

export function QuizSidePanel({
  elapsedSeconds,
  score,
  currentIndex,
  totalCards,
  mood,
  companionMessage,
  disableSkip,
  onSkip,
}: QuizSidePanelProps) {
  const asset = COMPANION_ASSETS[mood]

  return (
    <aside
      aria-label="Quiz status and companion"
      className="flex flex-col justify-between gap-6 bg-muted/30 p-6 lg:col-span-5"
    >
      <div className="flex flex-1 flex-col justify-center gap-6">
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1 rounded-md border border-border bg-card p-4">
            <span className="font-mono text-mono-sm text-muted-foreground uppercase">Time</span>
            <span className="font-mono text-headline-lg text-foreground tabular-nums">
              {formatElapsedTime(elapsedSeconds)}
            </span>
          </div>
          <div className="flex flex-col gap-1 rounded-md border border-border bg-card p-4">
            <span className="font-mono text-mono-sm text-muted-foreground uppercase">Score</span>
            <span className="font-mono text-headline-lg text-foreground tabular-nums">
              {`${score} / ${totalCards}`}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-4 rounded-lg border border-border bg-card p-4">
          <img
            src={asset.src}
            alt={asset.alt}
            className="size-16 shrink-0 rounded-md border border-border bg-secondary object-cover"
          />
          <div className="flex-1 rounded-md border border-border bg-background p-4">
            <p className="text-sm/relaxed text-pretty text-foreground">{`"${companionMessage}"`}</p>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Progress</span>
            <span className="font-mono text-mono-sm text-muted-foreground tabular-nums">
              {`${totalCards} sentences`}
            </span>
          </div>
          <div className="flex gap-2">
            {Array.from({ length: totalCards }).map((_, idx) => (
              <div
                key={idx}
                className={
                  idx < currentIndex
                    ? "h-2 flex-1 rounded-sm bg-primary"
                    : idx === currentIndex
                      ? "h-2 flex-1 rounded-sm border border-primary bg-secondary"
                      : "h-2 flex-1 rounded-sm bg-muted"
                }
              />
            ))}
          </div>
        </div>
      </div>

      <footer className="flex items-center justify-between border-t border-border pt-4">
        <span className="font-mono text-mono-sm text-muted-foreground">Press Enter to submit</span>
        <Button type="button" variant="outline" size="sm" disabled={disableSkip} onClick={onSkip}>
          Skip sentence
        </Button>
      </footer>
    </aside>
  )
}
