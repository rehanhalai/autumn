import { useEffect, useState } from "react"

import { ThemeProvider } from "@/components/theme-provider"
import { Button } from "@/components/ui/button"

export function App() {
  const [apiStatus, setApiStatus] = useState<string>("checking...")

  useEffect(() => {
    let active = true
    fetch("/api/health")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((data: { status: string }) => {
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
    <ThemeProvider>
      <main className="flex min-h-svh items-center justify-center p-6">
        <div className="flex max-w-md flex-col items-start gap-4 text-sm">
          <h1 className="font-heading text-2xl font-semibold tracking-tight">Autumn</h1>
          <p className="text-muted-foreground">
            Monorepo skeleton ready (FastAPI + React + Vite + shadcn/ui).
          </p>
          <p className="font-mono text-xs text-muted-foreground">API health: {apiStatus}</p>
          <Button type="button" onClick={() => window.location.reload()}>
            Reload
          </Button>
        </div>
      </main>
    </ThemeProvider>
  )
}

export default App
