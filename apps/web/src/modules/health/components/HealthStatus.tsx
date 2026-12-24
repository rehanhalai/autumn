import { RefreshIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useEffect, useState } from "react"

import { getHealth } from "@/modules/health/api/get-health"
import { AutumnWordmark } from "@/shared/components/brand-logo"
import { ThemeToggle } from "@/shared/components/theme-toggle"
import { cn } from "@/shared/lib/utils"
import { Button } from "@/shared/ui/button"

export function HealthStatus() {
  const [apiStatus, setApiStatus] = useState<string>("checking...")

  useEffect(() => {
    let active = true
    getHealth()
      .then((data) => {
        if (active) {
          setApiStatus(data.status)
        }
      })
      .catch(() => {
        if (active) {
          setApiStatus("offline")
        }
      })
    return () => {
      active = false
    }
  }, [])

  const isHealthy = apiStatus === "ok"

  return (
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
      <div className="flex items-center gap-3">
        <AutumnWordmark />
        <h1 className="sr-only">Autumn</h1>
        <p className="hidden text-sm text-muted-foreground sm:block">
          Local-first reading companion
        </p>
      </div>

      <div className="flex items-center gap-2">
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-mono-sm",
            isHealthy
              ? "border-secondary/30 bg-secondary-container text-on-secondary-container"
              : "border-border bg-card text-muted-foreground"
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              "size-1.5 rounded-full",
              isHealthy ? "bg-secondary" : "bg-muted-foreground"
            )}
          />
          API health: {apiStatus}
        </span>

        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Reload"
          title="Reload"
          onClick={() => window.location.reload()}
        >
          <HugeiconsIcon icon={RefreshIcon} size={16} strokeWidth={1.8} aria-hidden="true" />
        </Button>

        <ThemeToggle />
      </div>
    </header>
  )
}
