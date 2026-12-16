import { useEffect, useState } from "react"

import { getHealth } from "@/modules/health/api/get-health"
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

  return (
    <div className="flex max-w-md flex-col items-start gap-4 text-sm">
      <h1 className="font-heading text-2xl font-semibold tracking-tight">Autumn</h1>
      <p className="text-muted-foreground">
        Modular monorepo skeleton ready (FastAPI + React + Vite + shadcn/ui).
      </p>
      <p className="font-mono text-xs text-muted-foreground">API health: {apiStatus}</p>
      <Button type="button" onClick={() => window.location.reload()}>
        Reload
      </Button>
    </div>
  )
}
