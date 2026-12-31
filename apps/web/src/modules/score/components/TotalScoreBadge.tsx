import { Tooltip, TooltipContent, TooltipTrigger } from "@/shared/ui/tooltip"

interface TotalScoreBadgeProps {
  score: number | null
}

export function TotalScoreBadge({ score }: TotalScoreBadgeProps) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <div
            className="flex cursor-default items-center justify-between border-t border-sidebar-border px-4 py-2.5"
            aria-label="Total score"
          >
            <span className="text-xs font-medium text-muted-foreground">Total score</span>
            <span className="font-mono text-xs font-semibold text-foreground tabular-nums">
              {score !== null ? score : "—"}
            </span>
          </div>
        }
      />
      <TooltipContent side="right">
        Only right answers on your first try count toward your total score.
      </TooltipContent>
    </Tooltip>
  )
}
