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
      className="flex flex-col gap-4 rounded-lg border border-outline-variant bg-surface-container-lowest p-6 shadow-card"
    >
      <div className="flex items-center justify-between border-b border-outline-variant pb-3">
        <h2 className="text-headline-md text-on-surface">Original Text</h2>
        <span className="text-mono-sm text-on-surface-variant">
          {sentences.length} {sentences.length === 1 ? "sentence" : "sentences"}
        </span>
      </div>

      <ol className="flex max-h-[60vh] max-w-[68ch] flex-col gap-2 overflow-y-auto pr-1">
        {sentences.map((sentence) => {
          const isActive = activeSentenceId === sentence.id
          return (
            <li
              key={sentence.id}
              data-sentence-id={sentence.id}
              data-active={isActive ? "true" : "false"}
              ref={setSentenceRef(sentence.id)}
              className={cn(
                "rounded-sm border border-transparent px-3 py-2 text-reading-md transition-colors duration-120 ease-autumn",
                isActive
                  ? "border-primary/30 bg-highlight-amber text-on-surface"
                  : "text-on-surface/90"
              )}
            >
              <span className="mr-2 text-mono-sm text-on-surface-variant">[S{sentence.id}]</span>
              <span>{sentence.text}</span>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
