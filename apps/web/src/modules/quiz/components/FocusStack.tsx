import type { CSSProperties } from "react"

import type { QuizCard } from "@/modules/quiz/types"

interface FocusStackProps {
  cards: QuizCard[]
  currentIndex: number
  revealedAnswer: string | null
}

const BLANK_TOKEN = "_____"

function renderActivePrompt(prompt: string, revealedAnswer: string | null) {
  const splitIdx = prompt.indexOf(BLANK_TOKEN)
  if (splitIdx === -1) {
    return prompt
  }
  const before = prompt.slice(0, splitIdx)
  const after = prompt.slice(splitIdx + BLANK_TOKEN.length)
  const isFilled = revealedAnswer !== null

  return (
    <>
      {before}
      <span
        data-testid="blank-pill"
        className={
          isFilled
            ? "mx-1 inline-flex items-center rounded-sm bg-primary px-2 py-0.5 font-mono text-mono-sm text-primary-foreground transition-colors duration-300"
            : "mx-1 inline-flex items-center rounded-sm border border-primary bg-secondary px-2 py-0.5 font-mono text-mono-sm text-primary transition-colors duration-300"
        }
      >
        {isFilled ? revealedAnswer : "______"}
      </span>
      {after}
    </>
  )
}

function getSlotStyle(offset: number): CSSProperties {
  if (offset === 0) {
    return {
      transform: "translate(-50%, -50%) translateY(0px) scale(1)",
      opacity: 1,
      filter: "blur(0px)",
      zIndex: 3,
      pointerEvents: "auto",
    }
  }
  if (offset === -1) {
    return {
      transform: "translate(-50%, -50%) translateY(-108px) scale(0.92)",
      opacity: 0.55,
      filter: "blur(2.2px)",
      zIndex: 2,
      pointerEvents: "none",
    }
  }
  if (offset === 1) {
    return {
      transform: "translate(-50%, -50%) translateY(108px) scale(0.92)",
      opacity: 0.55,
      filter: "blur(2.2px)",
      zIndex: 2,
      pointerEvents: "none",
    }
  }
  if (offset === -2) {
    return {
      transform: "translate(-50%, -50%) translateY(-188px) scale(0.84)",
      opacity: 0.28,
      filter: "blur(4.5px)",
      zIndex: 1,
      pointerEvents: "none",
    }
  }
  if (offset === 2) {
    return {
      transform: "translate(-50%, -50%) translateY(188px) scale(0.84)",
      opacity: 0.28,
      filter: "blur(4.5px)",
      zIndex: 1,
      pointerEvents: "none",
    }
  }

  const direction = offset < 0 ? -1 : 1
  return {
    transform: `translate(-50%, -50%) translateY(${direction * 255}px) scale(0.78)`,
    opacity: 0,
    filter: "blur(6px)",
    zIndex: 0,
    pointerEvents: "none",
  }
}

export function FocusStack({ cards, currentIndex, revealedAnswer }: FocusStackProps) {
  return (
    <div className="relative min-h-104 flex-1 overflow-hidden">
      {cards.map((card, idx) => {
        const offset = idx - currentIndex
        if (Math.abs(offset) > 3) {
          return null
        }

        const isActive = offset === 0
        const showPlain = offset < 0 || offset > 0

        return (
          <p
            key={card.id}
            data-testid={isActive ? "active-sentence" : undefined}
            aria-hidden={!isActive}
            style={{
              ...getSlotStyle(offset),
              transition:
                "transform 560ms cubic-bezier(0.22, 1, 0.36, 1), opacity 520ms ease, filter 520ms ease",
            }}
            className={
              isActive
                ? "absolute top-1/2 left-1/2 w-full max-w-prose px-2 text-center font-serif text-2xl/relaxed font-medium text-pretty text-foreground will-change-transform"
                : "absolute top-1/2 left-1/2 w-full max-w-prose px-2 text-center font-serif text-lg/relaxed text-pretty text-muted-foreground select-none will-change-transform"
            }
          >
            {isActive && !showPlain
              ? renderActivePrompt(card.prompt, revealedAnswer)
              : card.source_text}
          </p>
        )
      })}
    </div>
  )
}
