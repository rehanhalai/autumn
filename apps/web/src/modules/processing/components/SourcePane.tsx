import { useScrollToSentence } from "@/modules/processing/hooks/use-scroll-to-sentence"
import type { SentenceItem } from "@/modules/processing/types"
import { cn } from "@/shared/lib/utils"

interface SourcePaneProps {
  sentences: SentenceItem[]
  activeSentenceId: number | null
}

export function SourcePane({ sentences, activeSentenceId }: SourcePaneProps) {
  const { setSentenceRef } = useScrollToSentence(activeSentenceId)

  return (
    <section
      aria-label="Original Text"
      className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-xs"
    >
      <div className="flex items-center justify-between border-b pb-2">
        <h2 className="font-heading text-base font-semibold">Original Text</h2>
        <span className="font-mono text-xs text-muted-foreground">
          {sentences.length} {sentences.length === 1 ? "sentence" : "sentences"}
        </span>
      </div>

      <ol className="flex max-h-[60vh] flex-col gap-2 overflow-y-auto pr-1">
        {sentences.map((sentence) => {
          const isActive = activeSentenceId === sentence.id
          return (
            <li
              key={sentence.id}
              data-sentence-id={sentence.id}
              data-active={isActive ? "true" : "false"}
              ref={setSentenceRef(sentence.id)}
              className={cn(
                "rounded-lg px-2.5 py-2 text-sm leading-relaxed transition-colors",
                isActive
                  ? "border border-primary/40 bg-primary/10 text-foreground"
                  : "text-foreground/90"
              )}
            >
              <span className="mr-2 font-mono text-xs font-semibold text-muted-foreground">
                [S{sentence.id}]
              </span>
              <span>{sentence.text}</span>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
