import { BookOpen, FileText, Link2, Plus, Trash2 } from "lucide-react"
import type { ReactNode } from "react"

import { TotalScoreBadge } from "@/modules/score"
import type { DocumentSummary } from "@/modules/summary/types"
import { ThemeToggle } from "@/shared/components/theme-toggle"
import { Button } from "@/shared/ui/button"
import { ScrollArea } from "@/shared/ui/scroll-area"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "@/shared/ui/sidebar"
import { Skeleton } from "@/shared/ui/skeleton"

interface AppShellProps {
  items: DocumentSummary[]
  activeDocId: number | null
  isLoading: boolean
  totalScore?: number | null
  onStartNew: () => void
  onSelectDocument: (id: number) => void
  onDeleteDocument: (id: number) => void
  children: ReactNode
}

function formatDocumentLabel(item: DocumentSummary): string {
  if (item.title) {
    return item.title
  }
  if (item.source_ref) {
    return item.source_ref
  }
  return `Document #${item.id}`
}

function isDocumentPending(item: DocumentSummary): boolean {
  return item.job_status === "queued" || item.job_status === "running"
}

function SourceTypeIcon({ sourceType }: { sourceType: DocumentSummary["source_type"] }) {
  switch (sourceType) {
    case "url":
      return <Link2 className="size-4 shrink-0" aria-hidden="true" />
    case "pdf":
      return <FileText className="size-4 shrink-0" aria-hidden="true" />
    default:
      return <FileText className="size-4 shrink-0" aria-hidden="true" />
  }
}

export function AppShell({
  items,
  activeDocId,
  isLoading,
  totalScore = null,
  onStartNew,
  onSelectDocument,
  onDeleteDocument,
  children,
}: AppShellProps) {
  return (
    <SidebarProvider>
      <Sidebar variant="sidebar" collapsible="offcanvas">
        <SidebarHeader className="gap-4 p-4">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2">
              <BookOpen className="size-5 text-primary" aria-hidden="true" />
              <span className="text-headline-md font-serif text-foreground">Autumn</span>
            </div>
            <span className="text-mono-sm font-mono text-muted-foreground">v1</span>
          </div>

          <Button
            type="button"
            variant="default"
            className="w-full justify-between"
            onClick={onStartNew}
          >
            <span>Start new</span>
            <Plus className="size-4" aria-hidden="true" />
          </Button>
        </SidebarHeader>

        <SidebarContent className="px-2">
          <SidebarGroup className="flex-1">
            <SidebarGroupLabel className="px-2 text-xs font-medium text-muted-foreground">
              History
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <ScrollArea className="h-[calc(100svh-13rem)]">
                <SidebarMenu>
                  {isLoading ? (
                    <div className="flex flex-col gap-2 px-2 py-1">
                      <Skeleton className="h-8 w-full rounded-md" />
                      <Skeleton className="h-8 w-full rounded-md" />
                      <Skeleton className="h-8 w-4/5 rounded-md" />
                    </div>
                  ) : items.length === 0 ? (
                    <p className="px-2 py-3 text-xs text-muted-foreground">
                      No saved summaries yet.
                    </p>
                  ) : (
                    items.map((item) => {
                      const pending = isDocumentPending(item)
                      return (
                        <SidebarMenuItem key={item.id}>
                          <SidebarMenuButton
                            type="button"
                            isActive={activeDocId === item.id}
                            tooltip={pending ? "Generating summary..." : formatDocumentLabel(item)}
                            onClick={() => onSelectDocument(item.id)}
                          >
                            <SourceTypeIcon sourceType={item.source_type} />
                            {pending ? (
                              <Skeleton
                                aria-label="Loading summary title"
                                className="h-3.5 w-28 rounded-sm bg-secondary"
                              />
                            ) : (
                              <span className="truncate">{formatDocumentLabel(item)}</span>
                            )}
                          </SidebarMenuButton>
                          <SidebarMenuAction
                            type="button"
                            showOnHover
                            aria-label={`Delete ${formatDocumentLabel(item)}`}
                            onClick={() => onDeleteDocument(item.id)}
                          >
                            <Trash2 className="size-3.5" aria-hidden="true" />
                          </SidebarMenuAction>
                        </SidebarMenuItem>
                      )
                    })
                  )}
                </SidebarMenu>
              </ScrollArea>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>

        <SidebarFooter className="gap-0 p-0">
          <TotalScoreBadge score={totalScore} />
          <div className="flex items-center justify-between border-t border-sidebar-border px-4 py-3">
            <span className="text-xs font-medium text-muted-foreground">Workspace</span>
            <ThemeToggle />
          </div>
        </SidebarFooter>
      </Sidebar>

      <SidebarInset className="bg-background">
        <div className="flex h-svh w-full flex-col overflow-hidden">
          <header className="flex items-center justify-between border-b border-border px-4 py-3 md:hidden">
            <div className="flex items-center gap-2">
              <SidebarTrigger aria-label="Toggle history sidebar" />
              <span className="font-serif text-lg font-semibold text-foreground">Autumn</span>
            </div>
            <ThemeToggle />
          </header>

          <main className="flex min-h-0 flex-1 flex-col overflow-hidden">{children}</main>
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
