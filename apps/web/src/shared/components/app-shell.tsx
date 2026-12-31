import { FileText, Link2, Plus, Trash2 } from "lucide-react"
import type { ReactNode } from "react"

import { TotalScoreBadge } from "@/modules/score"
import type { DocumentSummary } from "@/modules/summary/types"
import { AutumnIcon, AutumnWordmark } from "@/shared/components/brand-logo"
import { ThemeToggle } from "@/shared/components/theme-toggle"
import { useVisualPrefs } from "@/shared/components/visual-prefs-provider"
import { VisualPrefsSheet } from "@/shared/components/visual-prefs-sheet"
import { Button } from "@/shared/ui/button"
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
  useSidebar,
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

function SidebarVisualPrefsButton() {
  const { state } = useSidebar()
  return <VisualPrefsSheet sidebarCollapsed={state === "collapsed"} />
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
  const { prefs } = useVisualPrefs()
  const sidebarDefaultOpen =
    prefs.sidebarDefault === "expanded"
      ? true
      : prefs.sidebarDefault === "collapsed"
        ? false
        : undefined

  return (
    <SidebarProvider key={prefs.sidebarDefault} defaultOpen={sidebarDefaultOpen}>
      <Sidebar variant="sidebar" collapsible="icon">
        <SidebarHeader className="gap-3 p-4 group-data-[collapsible=icon]:items-center group-data-[collapsible=icon]:gap-2 group-data-[collapsible=icon]:p-2">
          <div className="flex items-center justify-between px-1 group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:gap-2 group-data-[collapsible=icon]:px-0">
            <div className="flex items-center gap-2 group-data-[collapsible=icon]:justify-center">
              <AutumnIcon
                className="hidden group-data-[collapsible=icon]:inline-flex"
                imgClassName="size-7"
              />
              <AutumnWordmark className="group-data-[collapsible=icon]:hidden" imgClassName="h-7" />
            </div>
            <SidebarTrigger aria-label="Toggle sidebar" className="hidden md:inline-flex" />
          </div>

          <Button
            type="button"
            variant="default"
            className="w-full justify-between group-data-[collapsible=icon]:size-8 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-0"
            onClick={onStartNew}
          >
            <span className="group-data-[collapsible=icon]:hidden">Start new</span>
            <Plus className="size-4" aria-hidden="true" />
          </Button>
        </SidebarHeader>

        <SidebarContent className="px-2 group-data-[collapsible=icon]:px-0">
          <SidebarGroup className="flex-1 group-data-[collapsible=icon]:items-center group-data-[collapsible=icon]:px-0">
            <SidebarGroupLabel className="px-2 text-xs font-medium text-muted-foreground group-data-[collapsible=icon]:hidden">
              History
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="gap-(--density-list-gap) group-data-[collapsible=icon]:items-center">
                {isLoading ? (
                  <div className="flex flex-col gap-2 px-2 py-1 group-data-[collapsible=icon]:items-center group-data-[collapsible=icon]:px-0">
                    <Skeleton className="h-8 w-full rounded-md group-data-[collapsible=icon]:size-8" />
                    <Skeleton className="h-8 w-full rounded-md group-data-[collapsible=icon]:size-8" />
                    <Skeleton className="h-8 w-4/5 rounded-md group-data-[collapsible=icon]:size-8" />
                  </div>
                ) : items.length === 0 ? (
                  <p className="px-2 py-3 text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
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
                              className="h-3.5 w-28 rounded-sm bg-secondary group-data-[collapsible=icon]:hidden"
                            />
                          ) : (
                            <span className="truncate group-data-[collapsible=icon]:hidden">
                              {formatDocumentLabel(item)}
                            </span>
                          )}
                        </SidebarMenuButton>
                        <SidebarMenuAction
                          type="button"
                          showOnHover
                          className="group-data-[collapsible=icon]:hidden"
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
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>

        <SidebarFooter className="gap-0 p-0">
          <div className="group-data-[collapsible=icon]:hidden">
            <TotalScoreBadge score={totalScore} />
          </div>
          <div className="flex items-center justify-between border-t border-sidebar-border px-4 py-3 group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:items-center group-data-[collapsible=icon]:gap-2 group-data-[collapsible=icon]:px-0">
            <span className="text-xs font-medium text-muted-foreground group-data-[collapsible=icon]:hidden">
              Workspace
            </span>
            <div className="flex items-center gap-1.5 group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:items-center">
              <SidebarVisualPrefsButton />
              <ThemeToggle />
            </div>
          </div>
        </SidebarFooter>
      </Sidebar>

      <SidebarInset className="bg-background">
        <div className="flex h-svh w-full flex-col overflow-hidden">
          <header className="flex items-center justify-between border-b border-border px-4 py-3 md:hidden">
            <div className="flex items-center gap-2">
              <SidebarTrigger aria-label="Toggle history sidebar" />
              <AutumnWordmark imgClassName="h-6" />
            </div>
            <div className="flex items-center gap-1.5">
              <VisualPrefsSheet />
              <ThemeToggle />
            </div>
          </header>

          <main className="flex min-h-0 flex-1 flex-col overflow-hidden">{children}</main>
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
