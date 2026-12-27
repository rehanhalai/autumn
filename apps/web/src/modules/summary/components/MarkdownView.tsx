import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"

import { cn } from "@/shared/lib/utils"

interface MarkdownViewProps {
  content: string
  className?: string
}

function normalizeMarkdown(raw: string): string {
  return raw
    .replace(/(?<!\|)\s+---\s+(?!\|)/g, "\n\n---\n\n")
    .replace(/\s+(#{1,6}\s+)/g, "\n\n$1")
    .replace(/:\s+-\s+/g, ":\n\n- ")
}

export function MarkdownView({ content, className }: MarkdownViewProps) {
  const normalized = normalizeMarkdown(content)
  return (
    <div
      className={cn(
        "flex w-full animate-in flex-col gap-3 text-sm/relaxed text-foreground duration-300 fade-in",
        className
      )}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <h1 className="pt-2 text-headline-md font-serif text-foreground">{children}</h1>
          ),
          h2: ({ children }) => (
            <h2 className="pt-2 text-base font-semibold text-foreground">{children}</h2>
          ),
          h3: ({ children }) => (
            <h3 className="pt-1 text-sm font-semibold text-foreground">{children}</h3>
          ),
          h4: ({ children }) => (
            <h4 className="pt-1 text-sm font-medium text-foreground">{children}</h4>
          ),
          p: ({ children }) => (
            <p className="text-sm/relaxed text-pretty wrap-anywhere text-foreground">{children}</p>
          ),
          ul: ({ children }) => (
            <ul className="flex list-disc flex-col gap-2 pl-6 text-sm/relaxed text-foreground marker:text-muted-foreground">
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol className="flex list-decimal flex-col gap-2 pl-6 text-sm/relaxed text-foreground marker:font-mono marker:text-muted-foreground">
              {children}
            </ol>
          ),
          li: ({ children }) => <li className="text-pretty">{children}</li>,
          blockquote: ({ children }) => (
            <blockquote className="border-l-2 border-border pl-4 text-muted-foreground italic">
              {children}
            </blockquote>
          ),
          code: ({ children, className: codeClassName }) => {
            const isBlock = Boolean(codeClassName?.includes("language-"))
            if (isBlock) {
              return (
                <code className="block overflow-x-auto rounded-md border border-border bg-secondary p-3 text-mono-sm font-mono text-foreground">
                  {children}
                </code>
              )
            }
            return (
              <code className="rounded-sm bg-secondary px-1 py-0.5 text-mono-sm font-mono text-foreground">
                {children}
              </code>
            )
          },
          pre: ({ children }) => <pre className="m-0">{children}</pre>,
          hr: () => <hr className="border-border" />,
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noreferrer"
              className="underline decoration-border underline-offset-4 transition-colors hover:text-primary"
            >
              {children}
            </a>
          ),
          table: ({ children }) => (
            <div className="my-2 w-full overflow-x-auto rounded-md border border-border bg-card">
              <table className="w-full border-collapse text-left text-sm">{children}</table>
            </div>
          ),
          th: ({ children }) => (
            <th className="border-b border-border bg-secondary px-3 py-2 text-left font-medium text-foreground">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="border-b border-border px-3 py-2 align-top wrap-anywhere text-foreground">
              {children}
            </td>
          ),
          tr: ({ children }) => <tr className="last:[&>td]:border-b-0">{children}</tr>,
          strong: ({ children }) => (
            <strong className="font-semibold text-foreground">{children}</strong>
          ),
        }}
      >
        {normalized}
      </ReactMarkdown>
    </div>
  )
}
