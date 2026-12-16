import { HealthStatus } from "@/modules/health"
import { ThemeProvider } from "@/shared/components/theme-provider"

export function App() {
  return (
    <ThemeProvider>
      <main className="flex min-h-svh items-center justify-center p-6">
        <HealthStatus />
      </main>
    </ThemeProvider>
  )
}

export default App
