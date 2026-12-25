import { ArrowRight } from "lucide-react"
import type { FormEvent } from "react"

import { Button } from "@/shared/ui/button"
import { Input } from "@/shared/ui/input"

interface AnswerInputBarProps {
  value: string
  onChange: (value: string) => void
  onSubmit: () => void
  onRevealHint: () => void
  hintVisible: boolean
  hintLetter: string
  disabled: boolean
}

export function AnswerInputBar({
  value,
  onChange,
  onSubmit,
  onRevealHint,
  hintVisible,
  hintLetter,
  disabled,
}: AnswerInputBarProps) {
  const handleFormSubmit = (event: FormEvent) => {
    event.preventDefault()
    onSubmit()
  }

  return (
    <div className="flex flex-col gap-2">
      {hintVisible && hintLetter ? (
        <div className="self-start rounded-sm border border-border bg-secondary px-2.5 py-1 font-mono text-mono-sm text-foreground">
          {`Hint: starts with "${hintLetter}"`}
        </div>
      ) : null}

      <form
        onSubmit={handleFormSubmit}
        className="flex items-center gap-2 rounded-md border border-border bg-card p-2"
      >
        <Input
          type="text"
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          aria-label="Your answer"
          placeholder="Type the missing word and press Enter..."
          className="h-9 flex-1 border-0 bg-transparent text-sm shadow-none focus-visible:ring-0"
        />
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={disabled}
          onClick={onRevealHint}
        >
          Hint
        </Button>
        <Button
          type="submit"
          size="icon-sm"
          disabled={disabled || !value.trim()}
          aria-label="Submit answer"
        >
          <ArrowRight className="size-4" aria-hidden="true" />
        </Button>
      </form>
    </div>
  )
}
