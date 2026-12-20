import { QueryClient, QueryClientProvider } from "@tanstack/react-query"

import { HealthStatus } from "@/modules/health"
import { SplitWorkspace } from "@/modules/processing"
import { ThemeProvider } from "@/shared/components/theme-provider"

const queryClient = new QueryClient()

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <main className="mx-auto flex min-h-svh w-full max-w-6xl flex-col gap-6 p-6">
          <HealthStatus />
          <SplitWorkspace />
        </main>
      </ThemeProvider>
    </QueryClientProvider>
  )
}

export default App
