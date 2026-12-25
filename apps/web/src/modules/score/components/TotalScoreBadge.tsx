interface TotalScoreBadgeProps {
  score: number | null
}

export function TotalScoreBadge({ score }: TotalScoreBadgeProps) {
  return (
    <div
      className="flex items-center justify-between border-t border-sidebar-border px-4 py-2.5"
      aria-label="Total score"
    >
      <span className="text-xs font-medium text-muted-foreground">Total score</span>
      <span className="font-mono text-xs font-semibold text-foreground tabular-nums">
        {score !== null ? score : "—"}
      </span>
    </div>
  )
}
